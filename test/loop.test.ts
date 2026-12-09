import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Loop } from "../src/lib/engine.ts";
import type { LogLine } from "../src/lib/log.ts";
import type { HostEvent, SessionMessage } from "../types/host";
import { FakeHost } from "./fake-host.ts";

const dir = join(import.meta.dir, "fixtures/m1");
const session = "s1";

function event(type: string, seq: number, extra: Record<string, unknown> = {}): HostEvent {
  return {
    id: `evt-${seq}-${type}`,
    created: 0,
    type,
    durable: { aggregateID: session, seq, version: 1 },
    data: { sessionID: session, ...extra },
  };
}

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
      for (const scripted of fixture.events) {
        const data =
          scripted.type === "session.usage.updated"
            ? { tokens: fixture.usage }
            : scripted.type === "session.execution.interrupted"
              ? { reason: scripted.reason }
              : scripted.type === "session.execution.failed"
                ? { error: { type: "provider.no-route" } }
                : {};
        await loop.onEvent(event(scripted.type, scripted.seq, data));
      }

      const last = logs[logs.length - 1];
      expect(last?.decision).toBe(fixture.expect.decision);
      expect(host.sends.length).toBe(fixture.expect.sends);
      if (fixture.expect.discard) expect(logs.some((line) => line.decision === "discard")).toBe(true);
    });
  }
});
describe("loop guards", () => {
  const make = () => {
    const host = new FakeHost();
    host.messages = [{ id: "a1", type: "assistant", content: [{ type: "text", text: "still working" }] }] as SessionMessage[];
    const logs: LogLine[] = [];
    const loop = new Loop(host, { owner: "test", log: (line) => logs.push(line), runner: async () => ({ code: 0, timedOut: false, output: "" }) });
    return { host, loop, logs };
  };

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

  test("cancel removes the state and logs cancelled", async () => {
    const { host, loop, logs } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.cancel(session);
    expect(host.storageMap.has(`ralph:${session}`)).toBe(false);
    expect(logs.at(-1)?.decision).toBe("cancelled");
  });

  test("missing usage data degrades instead of crashing", async () => {
    const { host, loop } = make();
    await loop.start(session, "max=3\nFix", "command");
    await loop.onEvent(event("session.usage.updated", 4, {}));
    await loop.onEvent(event("session.execution.succeeded", 5));
    expect(host.sends.length).toBe(1);
  });
});
