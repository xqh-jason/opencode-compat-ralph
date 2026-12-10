import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Loop } from "../src/lib/engine.ts";
import { isVerifying, killVerify, runProcess } from "../src/lib/judge.ts";
import type { LogLine } from "../src/lib/log.ts";
import { leaseKey, stateKey } from "../src/lib/state.ts";
import type { HostEvent, SessionMessage } from "../types/host";
import { FakeHost } from "./fake-host.ts";

const dir = join(import.meta.dir, "fixtures/m1");
const session = "s1";

function event(type: string, seq: number, extra: Record<string, unknown> = {}): HostEvent {
  return {
    id: `evt-${seq}-${type}`,
    created: seq * 1000,
    type,
    durable: { aggregateID: session, seq, version: 1 },
    data: { sessionID: session, ...extra },
  };
}

const assistant = (id: string, text: string): SessionMessage => ({
  id,
  type: "assistant",
  content: [{ type: "text", text }],
});

describe("M1 fixtures", () => {
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    test(file, async () => {
      const fixture = JSON.parse(readFileSync(join(dir, file), "utf8"));
      const host = new FakeHost();
      host.messages = fixture.messages as SessionMessage[];
      if (fixture.corrupt) host.storageMap.set(`ralph:${session}`, fixture.corrupt);

      const logs: LogLine[] = [];
      const loop = new Loop(host, {
        owner: "test",
        log: (line) => logs.push(line),
        runner: async () => fixture.verify ?? { code: 0, timedOut: false, output: "" },
      });

      if (fixture.origin === "command") await loop.start(session, fixture.entry, "command");
      let usageIndex = 0;
      let turnIndex = 0;
      for (const scripted of fixture.events) {
        if (scripted.type === "session.execution.succeeded" && fixture.turns) {
          host.messages = fixture.turns[turnIndex++] as SessionMessage[];
        }
        const data =
          scripted.type === "session.usage.updated"
            ? { tokens: Array.isArray(fixture.usage) ? fixture.usage[usageIndex++] : fixture.usage }
            : scripted.type === "session.execution.interrupted"
              ? { reason: scripted.reason }
              : scripted.type === "session.execution.failed"
                ? { error: { type: "provider.no-route" } }
                : {};
        await loop.onEvent(event(scripted.type, scripted.seq, data));
      }

      const last = logs[logs.length - 1];
      expect(last?.decision).toBe(fixture.expect.decision);
      expect(last?.reason).toBe(fixture.expect.reason);
      expect(host.sends.length).toBe(fixture.expect.sends);
      expect(logs.length).toBe(fixture.expect.lines);
      if (fixture.expect.discard) expect(logs.some((line) => line.decision === "discard")).toBe(true);
    });
  }
});

describe("loop guards", () => {
  const make = (messages: SessionMessage[] = [assistant("a1", "still working")]) => {
    const host = new FakeHost();
    host.messages = messages;
    const logs: LogLine[] = [];
    const loop = new Loop(host, {
      owner: "test",
      log: (line) => logs.push(line),
      runner: async () => ({ code: 0, timedOut: false, output: "" }),
    });
    return { host, loop, logs };
  };

  test("execution.started never drives the loop", async () => {
    const { host, loop } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.started", 2));
    expect(host.sends.length).toBe(0);
  });

  test("execution.failed ends the run and sends nothing", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.failed", 3, { error: { type: "provider.no-route" } }));
    expect(logs.at(-1)?.decision).toBe("failed");
    expect(host.sends.length).toBe(0);
  });

  test("a duplicate durable.seq never produces a second send", async () => {
    const { host, loop } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(host.sends.length).toBe(1);
  });

  test("a replayed assistant message id never produces a second send", async () => {
    const { host, loop } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(host.sends.length).toBe(1);
  });

  test("a terminal state ignores later events", async () => {
    const { host, loop, logs } = make([assistant("a1", "done\nRALPH_DONE")]);
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("done");
    const count = logs.length;
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(logs.length).toBe(count);
    expect(host.sends.length).toBe(0);
  });

  test("a new user message pauses before the next send", async () => {
    const { host, loop, logs } = make([{ id: "u1", type: "user", text: "/ralph max=3 Fix" }, assistant("a1", "still working")]);
    await loop.start(session, "max=3\nFix", "command");
    host.messages = [assistant("a1", "still working"), { id: "u2", type: "user", text: "stop" }];
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("paused");
    expect(logs.at(-1)?.reason).toBe("user-message");
    expect(host.sends.length).toBe(0);
  });

  test("the loop's own prompt fallback is adopted, not treated as a human", async () => {
    const { host, loop, logs } = make();
    host.failSynthetic = true;
    host.promptAppearsAsUser = true;
    await loop.start(session, "max=2\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    host.messages = [assistant("a1", "still working"), { id: "u2", type: "user", text: host.sends[0] ?? "" }, assistant("a2", "still working")];
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(logs.some((line) => line.reason === "user-message")).toBe(false);
    expect(host.sends.length).toBe(1);
  });

  test("the wall cap ends the run with its own reason", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=5 wall=1s\nFix", "command");
    host.clock += 1000;
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("budget");
    expect(logs.at(-1)?.reason).toBe("wall");
    expect(host.sends.length).toBe(0);
  });

  test("cancel removes the state and a replay does not restart the entry", async () => {
    const { host, loop, logs } = make([
      { id: "u1", type: "user", text: "RALPH max=3\nFix" },
      assistant("a1", "still working"),
    ]);
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(host.sends.length).toBe(1);
    await host.storage.set(leaseKey(session), { owner: "other", until: host.now() + 60_000 });
    await loop.cancel(session);
    expect(host.storageMap.has(stateKey(session))).toBe(false);
    expect(host.storageMap.has(leaseKey(session))).toBe(false);
    expect(logs.filter((line) => line.decision === "cancelled").length).toBe(1);
    const afterCancel = logs.length;
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(logs.length).toBe(afterCancel);
    expect(host.sends.length).toBe(1);
  });

  test("a rejected entry sends a usage reply and starts nothing", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=0\nFix", "command");
    expect(logs.at(-1)?.decision).toBe("reject");
    expect(host.sends.length).toBe(1);
    expect(host.sends[0]).toContain("Usage:");
  });

  test("a pending resume yields to a new human message", async () => {
    const { host, loop, logs } = make([
      { id: "u0", type: "user", text: "/ralph max=3 Fix" },
      assistant("a1", "still working"),
    ]);
    await loop.start(session, "max=3\nFix", "command");
    const state = host.storageMap.get(`ralph:${session}`) as Record<string, unknown>;
    state.pending = 2;
    state.iteration = 1;
    state.lastJudgedId = "a1";
    host.messages = [
      { id: "u0", type: "user", text: "/ralph max=3 Fix" },
      assistant("a1", "still working"),
      { id: "u2", type: "user", text: "stop, I need to say something" },
    ];
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("paused");
    expect(logs.at(-1)?.reason).toBe("user-message");
    expect(host.sends.length).toBe(0);
  });

  test("a pending resume still sends when no human message arrived", async () => {
    const { host, loop, logs } = make([
      { id: "u0", type: "user", text: "/ralph max=3 Fix" },
      assistant("a1", "still working"),
    ]);
    await loop.start(session, "max=3\nFix", "command");
    const state = host.storageMap.get(`ralph:${session}`) as Record<string, unknown>;
    state.pending = 2;
    state.iteration = 1;
    state.lastJudgedId = "a1";
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("send");
    expect(logs.at(-1)?.reason).toBe("resume");
    expect(host.sends.length).toBe(1);
  });
  test("a rejected command entry leaves a running verify and the lease intact", async () => {
    const host = new FakeHost();
    host.messages = [
      { id: "u0", type: "user", text: "/ralph max=3 Fix" },
      assistant("a1", "still working"),
    ];
    const loop = new Loop(host, { owner: "test", log: () => {}, runner: runProcess });
    await loop.start(session, "max=3\nFix", "command");
    await host.storage.set(leaseKey(session), { owner: "other", until: host.now() + 60_000 });
    const running = runProcess("sleep 5", { cwd: process.cwd(), timeoutMs: 60_000, sessionID: session });
    try {
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(isVerifying(session)).toBe(true);
      await loop.start(session, "max=0 broken", "command");
      expect(isVerifying(session)).toBe(true);
      expect(await host.storage.get(leaseKey(session))).toMatchObject({ owner: "other" });
    } finally {
      killVerify(session);
      await running;
    }
  });

  test("a rejected prefix entry is consumed so its usage reply cannot retrigger it", async () => {
    const host = new FakeHost();
    host.messages = [
      { id: "u1", type: "user", text: "RALPH oops" },
      assistant("a1", "ok"),
    ];
    const logs: LogLine[] = [];
    const loop = new Loop(host, {
      owner: "test",
      log: (line) => logs.push(line),
      runner: async () => ({ code: 0, timedOut: false, output: "" }),
    });
    await loop.onEvent(event("session.execution.succeeded", 3));
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(host.sends.length).toBe(1);
    expect(logs.filter((line) => line.decision === "reject").length).toBe(1);
  });

  test("a reset seq with a newer timestamp is not treated as a duplicate", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=5\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    await loop.onEvent({ ...event("session.execution.interrupted", 3), created: 9_000, data: { sessionID: session, reason: "user" } });
    expect(logs.at(-1)?.decision).toBe("paused");
    expect(host.sends.length).toBe(1);
  });

  test("missing usage data degrades once and keeps the previous budget", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=5 tokens=100\nFix", "command");
    await loop.onEvent(event("session.usage.updated", 4, { tokens: {} }));
    await loop.onEvent(event("session.usage.updated", 5, { tokens: {} }));
    expect(logs.filter((line) => line.decision === "degrade").length).toBe(1);
  });

  test("a command entry whose message is not in context yet adopts it instead of pausing", async () => {
    const { host, loop, logs } = make([]);
    await loop.start(session, "max=3\nFix", "command");
    host.messages = [{ id: "u0", type: "user", text: "/ralph max=3 Fix" }, assistant("a1", "still working")];
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.some((line) => line.reason === "user-message")).toBe(false);
    expect(host.sends.length).toBe(1);
    host.messages = [
      { id: "u0", type: "user", text: "/ralph max=3 Fix" },
      assistant("a1", "still working"),
      { id: "u2", type: "user", text: "stop" },
      assistant("a2", "still working"),
    ];
    await loop.onEvent(event("session.execution.succeeded", 4));
    expect(logs.at(-1)?.reason).toBe("user-message");
  });

  test("two instances do not both drive the same turn", async () => {
    const { host, loop } = make([{ id: "u0", type: "user", text: "/ralph max=5 Fix" }, assistant("a1", "still working")]);
    await loop.start(session, "max=5\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(host.sends.length).toBe(1);
    host.messages = [{ id: "u0", type: "user", text: "/ralph max=5 Fix" }, assistant("a2", "still working")];
    const other = new Loop(host, { owner: "other", log: () => {}, runner: async () => ({ code: 0, timedOut: false, output: "" }) });
    await other.onEvent(event("session.execution.succeeded", 4));
    expect(host.sends.length).toBe(1);
  });

  test("a second entry starts a new run after a terminal", async () => {
    const { host, loop, logs } = make([
      { id: "u1", type: "user", text: "RALPH max=2\nFirst" },
      assistant("a1", "done\nRALPH_DONE"),
    ]);
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("done");
    host.messages = [
      { id: "u1", type: "user", text: "RALPH max=2\nFirst" },
      assistant("a1", "done\nRALPH_DONE"),
      { id: "u2", type: "user", text: "RALPH max=3\nSecond" },
      assistant("a2", "working"),
    ];
    await loop.onEvent(event("session.execution.succeeded", 5));
    expect(logs.at(-1)?.decision).toBe("send");
    expect(host.sends.length).toBe(1);
  });

  test("usage traffic cannot keep an inactive record alive", async () => {
    const { host, loop, logs } = make([
      { id: "u1", type: "user", text: "RALPH max=2\nFirst" },
      assistant("a1", "done\nRALPH_DONE"),
    ]);
    await loop.onEvent(event("session.execution.succeeded", 3));
    const before = JSON.stringify(host.storageMap.get("ralph:" + session));
    await loop.onEvent(event("session.usage.updated", 4, { tokens: { input: 5, output: 5 } }));
    expect(JSON.stringify(host.storageMap.get("ralph:" + session))).toBe(before);
    expect(logs.length).toBe(2);
  });

  test("both send paths failing ends the run", async () => {
    const { host, loop, logs } = make();
    host.failSynthetic = true;
    host.failPrompt = true;
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.at(-1)?.decision).toBe("failed");
    expect(logs.at(-1)?.reason).toBe("send");
  });

  test("a partially written record is discarded", async () => {
    const { host, loop, logs } = make([
      { id: "u1", type: "user", text: "RALPH max=2\nFix" },
      assistant("a1", "done\nRALPH_DONE"),
    ]);
    host.storageMap.set("ralph:" + session, { version: 1 });
    await loop.onEvent(event("session.execution.succeeded", 3));
    expect(logs.some((line) => line.reason === "corrupt-or-version")).toBe(true);
    expect(logs.at(-1)?.decision).toBe("done");
  });
});
