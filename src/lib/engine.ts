import type { HostEvent, SessionMessage } from "../../types/host";
import { parseEntry, taskPrompt, type ParseError, type ParsedEntry } from "./entry.ts";
import { capsHit, isDuplicate, lastUser, userMessageAfter } from "./guard.ts";
import type { Host } from "./host.ts";
import { judge, killVerify, lastAssistant, textOf, type Runner } from "./judge.ts";
import { makeLine, type LogLine } from "./log.ts";
import {
  acquireLease,
  consumedKey,
  leaseKey,
  loadState,
  removeState,
  saveState,
  sweep,
  type State,
  type Terminal,
} from "./state.ts";

export interface LoopOptions {
  runner: Runner;
  log: (line: LogLine) => void;
  owner: string;
}

const USAGE = 'Usage: /ralph max=N [promise=X] [verify="cmd"] [tokens=N] [wall=30m] <task>';
const EXECUTION_EVENTS = new Set([
  "session.execution.succeeded",
  "session.execution.interrupted",
  "session.execution.failed",
]);

function redact(text: string): string {
  return text
    .replace(/(bearer|token|secret|key|password|authorization)[=: ]+[^\s"']+/gi, "$1=[redacted]")
    .replace(/(sk-|ghp_|github_pat_)[\w-]+/gi, "[redacted]");
}

export class Loop {
  constructor(
    private readonly host: Host,
    private readonly options: LoopOptions,
  ) {}

  private emit(session: string, state: State | null, decision: string, reason: string): void {
    const now = this.host.now();
    this.options.log(
      makeLine(
        {
          session,
          iteration: state?.iteration ?? 0,
          max: state?.max ?? 0,
          decision,
          reason,
          tokens: state?.tokensSoFar ?? 0,
          elapsedMs: state ? now - state.startedAt : 0,
        },
        now,
      ),
    );
  }

  private async read(sessionID: string): Promise<readonly SessionMessage[]> {
    return this.host.context(sessionID);
  }

  private seed(parsed: ParsedEntry, lastUserID: string): State {
    const now = this.host.now();
    return {
      version: 1,
      active: true,
      iteration: 1,
      max: parsed.max,
      promise: parsed.promise,
      ...(parsed.verify ? { verify: parsed.verify } : {}),
      tokens: parsed.tokens,
      wallMs: parsed.wallMs,
      task: parsed.task,
      startedAt: now,
      updatedAt: now,
      tokensSoFar: 0,
      tokenBase: -1,
      lastSeq: 0,
      lastEventAt: 0,
      lastJudgedId: "",
      lastUserID,
      awaitingFirstUser: lastUserID === "",
      lastSent: "",
      pending: null,
      degradeLogged: false,
    };
  }

  async start(sessionID: string, input: string, origin: "command" | "prefix"): Promise<boolean> {
    const parsed = parseEntry(input, origin);
    if ("error" in parsed) {
      this.emit(sessionID, null, "reject", (parsed as ParseError).error);
      try {
        await this.host.synthetic(sessionID, USAGE);
      } catch {
        try {
          await this.host.prompt(sessionID, USAGE);
        } catch {}
      }
      return false;
    }
    killVerify(sessionID);
    await this.host.storage.remove(leaseKey(sessionID));
    let messages: readonly SessionMessage[] = [];
    try {
      messages = await this.read(sessionID);
    } catch {}
    const user = lastUser(messages);
    const state = this.seed(parsed, user?.id ?? "");
    await saveState(this.host.storage, sessionID, state);
    this.emit(sessionID, state, "start", `max=${state.max}`);
    return true;
  }

  async cancel(sessionID: string): Promise<void> {
    const state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) =>
      this.emit(sessionID, null, decision, reason),
    );
    if (!state) return;
    killVerify(sessionID);
    if (state.active) {
      try {
        await this.host.interrupt(sessionID);
      } catch {}
    }
    await removeState(this.host.storage, sessionID);
    this.emit(sessionID, state, "cancelled", "cancel");
  }

  private async stop(sessionID: string, state: State, terminal: Terminal, reason: string): Promise<void> {
    killVerify(sessionID);
    if (!(await this.stillActive(sessionID))) return; // cancelled during judge; do not resurrect
    state.active = false;
    state.pending = null;
    state.updatedAt = this.host.now();
    await saveState(this.host.storage, sessionID, state);
    await this.host.storage.remove(leaseKey(sessionID)); // a new run must not wait for this lease
    this.emit(sessionID, state, terminal, reason);
  }

  private async stillActive(sessionID: string): Promise<State | null> {
    const current = await loadState(this.host.storage, sessionID, this.host.now(), () => {});
    return current?.active ? current : null;
  }

  private async send(sessionID: string, state: State): Promise<"sent" | "cancelled" | "failed"> {
    const text = taskPrompt(state.task, state.iteration, state.max, state.promise);
    try {
      await this.host.synthetic(sessionID, text);
    } catch {
      try {
        await this.host.prompt(sessionID, text);
      } catch {
        return "failed";
      }
    }
    if (!(await this.stillActive(sessionID))) return "cancelled"; // cancelled while sending; do not resurrect
    state.lastSent = text;
    state.pending = null;
    state.updatedAt = this.host.now();
    await saveState(this.host.storage, sessionID, state);
    return "sent";
  }

  private async maybeStartFromPrefix(sessionID: string): Promise<State | null> {
    let messages: readonly SessionMessage[] = [];
    try {
      messages = await this.read(sessionID);
    } catch {
      return null;
    }
    const user = lastUser(messages);
    if (!user?.text || !/^RALPH\b/.test(user.text.trim())) return null;
    const consumed = await this.host.storage.get<string | { id: string; at: number }>(consumedKey(sessionID));
    const consumedId = typeof consumed === "string" ? consumed : consumed?.id;
    if (consumedId && consumedId === user.id) return null;
    // Consume before starting: a parse error must not re-enter on its own usage reply.
    await this.host.storage.set(consumedKey(sessionID), { id: user.id, at: this.host.now() });
    if (!(await this.start(sessionID, user.text, "prefix"))) return null;
    return this.stillActive(sessionID);
  }

  async onEvent(event: HostEvent): Promise<void> {
    const sessionID = event.data?.sessionID;
    if (!sessionID) return;

    if (event.type === "session.usage.updated") {
      const state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) =>
        this.emit(sessionID, null, decision, reason),
      );
      if (!state?.active) return; // a dead record must not be kept alive by usage traffic
      const tokens = (event.data as { tokens?: { input?: unknown; output?: unknown } }).tokens;
      const input = tokens?.input;
      const output = tokens?.output;
      if (typeof input !== "number" || typeof output !== "number" || !Number.isFinite(input) || !Number.isFinite(output)) {
        if (!state.degradeLogged) {
          state.degradeLogged = true;
          state.updatedAt = this.host.now();
          await saveState(this.host.storage, sessionID, state);
          this.emit(sessionID, state, "degrade", "usage-missing");
        }
        return;
      }
      const total = input + output;
      if (state.tokenBase < 0) state.tokenBase = total;
      state.tokensSoFar = Math.max(0, total - state.tokenBase);
      state.updatedAt = this.host.now();
      await saveState(this.host.storage, sessionID, state);
      return;
    }

    if (!EXECUTION_EVENTS.has(event.type)) return; // started and everything else never drives the loop

    let state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) =>
      this.emit(sessionID, null, decision, reason),
    );
    if (!state?.active) {
      // A finished or missing run can always be restarted by a fresh RALPH prefix.
      if (event.type !== "session.execution.succeeded") return;
      state = await this.maybeStartFromPrefix(sessionID);
      if (!state) return;
    }

    if (isDuplicate(state, event.durable?.seq, event.created)) return;
    if (typeof event.durable?.seq === "number") state.lastSeq = event.durable.seq;
    if (typeof event.created === "number") state.lastEventAt = event.created;

    if (!(await acquireLease(this.host.storage, sessionID, this.options.owner, this.host.now()))) return;
    if (!(await this.stillActive(sessionID))) return;

    if (event.type === "session.execution.interrupted") return this.stop(sessionID, state, "paused", "interrupted");
    if (event.type === "session.execution.failed") {
      const error = (event.data as { error?: { type?: string } }).error;
      return this.stop(sessionID, state, "failed", error?.type ?? "failed");
    }

    let messages: readonly SessionMessage[];
    try {
      messages = await this.read(sessionID);
    } catch {
      return this.stop(sessionID, state, "failed", "context");
    }

    const interrupt = userMessageAfter(state, messages);
    if (interrupt.adopt) {
      state.lastUserID = interrupt.adopt;
      state.awaitingFirstUser = false;
      state.updatedAt = this.host.now();
      await saveState(this.host.storage, sessionID, state);
    }
    if (interrupt.paused) return this.stop(sessionID, state, "paused", "user-message");

    // A crash between "mark pending" and "send" resumes with exactly one send,
    // but never over a new human message.
    if (state.pending != null) {
      state.iteration = state.pending;
      const result = await this.send(sessionID, state);
      if (result === "failed") return this.stop(sessionID, state, "failed", "send");
      this.emit(sessionID, state, "send", "resume");
      return;
    }

    const assistant = lastAssistant(messages);
    if (assistant && assistant.id === state.lastJudgedId) return;
    if (assistant) {
      state.lastJudgedId = assistant.id;
      state.updatedAt = this.host.now();
      await saveState(this.host.storage, sessionID, state);
    }

    const verdict = await judge({
      text: textOf(assistant),
      promise: state.promise,
      ...(state.verify ? { verify: state.verify } : {}),
      cwd: this.host.cwd,
      sessionID,
      runner: this.options.runner,
    });
    if (verdict.verify) {
      const detail = verdict.verify.timedOut ? "timeout" : "exit=" + String(verdict.verify.code);
      this.emit(sessionID, state, "verify", detail + " output=" + redact(verdict.verify.output.slice(-200)));
    }
    if (verdict.done) return this.stop(sessionID, state, "done", verdict.reason);

    const current = await this.stillActive(sessionID);
    if (!current) return;
    Object.assign(state, current);

    const cap = capsHit(state, this.host.now());
    if (cap) return this.stop(sessionID, state, cap.terminal, cap.reason);

    state.iteration += 1;
    state.pending = state.iteration; // mark before send so a crash can resume
    state.updatedAt = this.host.now();
    await saveState(this.host.storage, sessionID, state);
    const active = await this.stillActive(sessionID);
    if (!active) return;
    const result = await this.send(sessionID, state);
    if (result === "failed") return this.stop(sessionID, state, "failed", "send");
    this.emit(sessionID, state, "send", "iteration");
  }

  async sweep(): Promise<void> {
    await sweep(this.host.storage, this.host.now(), (decision, reason) => this.emit("", null, decision, reason));
  }
}