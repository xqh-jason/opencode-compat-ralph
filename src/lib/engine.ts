import type { HostEvent, SessionMessage } from "../../types/host";
import { parseEntry, taskPrompt, type ParseError, type ParsedEntry } from "./entry.ts";
import { capsHit, isDuplicate, lastUserID, userMessageAfter } from "./guard.ts";
import { judge, lastAssistant, textOf, type Runner } from "./judge.ts";
import { makeLine, type LogLine } from "./log.ts";
import {
  DEFAULT_PROMISE,
  acquireLease,
  loadState,
  removeState,
  saveState,
  type State,
  type Store,
  type Terminal,
} from "./state.ts";

export interface LoopOptions {
  runner: Runner;
  log: (line: LogLine) => void;
  owner: string;
}

export class Loop {
  constructor(private readonly host: { version: string; cwd: string; storage: Store; context(sessionID: string): Promise<readonly SessionMessage[]>; synthetic(sessionID: string, text: string): Promise<void>; prompt(sessionID: string, text: string): Promise<void>; now(): number }, private readonly options: LoopOptions) {}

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
    try {
      return await this.host.context(sessionID);
    } catch {
      return [];
    }
  }

  private seed(parsed: ParsedEntry, sessionID: string, lastUser: string): State {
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
      lastSeq: 0,
      lastJudgedId: "",
      lastUserID: lastUser,
      lastSent: "",
    };
  }

  async start(sessionID: string, input: string, origin: "command" | "prefix"): Promise<boolean> {
    const parsed = parseEntry(input, origin);
    if ("error" in parsed) {
      this.emit(sessionID, null, "reject", (parsed as ParseError).error);
      return false;
    }
    const messages = await this.read(sessionID);
    const state = this.seed(parsed, sessionID, lastUserID(messages));
    await saveState(this.host.storage, sessionID, state);
    this.emit(sessionID, state, "start", `max=${state.max}`);
    return true;
  }

  async cancel(sessionID: string): Promise<void> {
    const state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) => this.emit(sessionID, null, decision, reason));
    await removeState(this.host.storage, sessionID);
    this.emit(sessionID, state, "cancelled", "cancel");
  }

  private async stop(sessionID: string, state: State, terminal: Terminal, reason: string): Promise<void> {
    state.active = false;
    state.updatedAt = this.host.now();
    await saveState(this.host.storage, sessionID, state);
    this.emit(sessionID, state, terminal, reason);
  }

  private async send(sessionID: string, state: State): Promise<boolean> {
    const text = taskPrompt(state.task, state.iteration, state.max, state.promise);
    try {
      await this.host.synthetic(sessionID, text);
      state.lastSent = text;
      return true;
    } catch {
      try {
        await this.host.prompt(sessionID, text);
        state.lastSent = text;
        return true;
      } catch {
        return false;
      }
    }
  }

  async onEvent(event: HostEvent): Promise<void> {
    const sessionID = event.data?.sessionID;
    if (!sessionID) return;

    if (event.type === "session.usage.updated") {
      const state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) => this.emit(sessionID, null, decision, reason));
      const tokens = (event.data as { tokens?: { input?: number; output?: number } }).tokens;
      if (!state || !tokens) return;
      state.tokensSoFar = (tokens.input ?? 0) + (tokens.output ?? 0);
      state.updatedAt = this.host.now();
      await saveState(this.host.storage, sessionID, state);
      return;
    }

    if (!event.type.startsWith("session.execution.")) return;

    let state = await loadState(this.host.storage, sessionID, this.host.now(), (decision, reason) => this.emit(sessionID, null, decision, reason));
    if (!state) {
      if (event.type !== "session.execution.succeeded") return;
      const messages = await this.read(sessionID);
      const first = messages.find((message) => message.type === "user" && typeof message.text === "string");
      if (!first?.text) return;
      if (!/^RALPH\b/.test(first.text.trim())) return;
      if (!(await this.start(sessionID, first.text, "prefix"))) return;
      state = await loadState(this.host.storage, sessionID, this.host.now(), () => {});
      if (!state) return;
    }

    const seq = event.durable?.seq;
    if (isDuplicate(state, seq)) return;
    if (typeof seq === "number") state.lastSeq = seq;

    if (!(await acquireLease(this.host.storage, sessionID, this.options.owner, this.host.now()))) return;

    if (event.type === "session.execution.interrupted") return this.stop(sessionID, state, "paused", "interrupted");
    if (event.type === "session.execution.failed") {
      const error = (event.data as { error?: { type?: string } }).error;
      return this.stop(sessionID, state, "failed", error?.type ?? "failed");
    }

    const messages = await this.read(sessionID);
    if (userMessageAfter(state, messages)) return this.stop(sessionID, state, "paused", "user-message");

    const assistant = lastAssistant(messages);
    const text = textOf(assistant);
    if (assistant) state.lastJudgedId = assistant.id;

    const verdict = await judge({
      text,
      promise: state.promise,
      ...(state.verify ? { verify: state.verify } : {}),
      cwd: this.host.cwd,
      runner: this.options.runner,
    });
    if (verdict.done) return this.stop(sessionID, state, "done", verdict.reason);

    const cap = capsHit(state, this.host.now());
    if (cap) return this.stop(sessionID, state, cap, cap);

    state.iteration += 1;
    state.updatedAt = this.host.now();
    await saveState(this.host.storage, sessionID, state);
    if (!(await this.send(sessionID, state))) return this.stop(sessionID, state, "failed", "send");
    this.emit(sessionID, state, "send", "iteration");
  }
}

export { DEFAULT_PROMISE };
