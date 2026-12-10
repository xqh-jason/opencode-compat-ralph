import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const load = (path: string) =>
  readFileSync(join(root, path), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));

describe("recorded host traces", () => {
  test("the P1 trace keeps the measured envelope and order", () => {
    const events = load("test/fixtures/p1-events.jsonl");
    expect(events.length).toBe(12);
    for (const event of events) {
      expect(typeof event.id).toBe("string");
      expect(typeof event.created).toBe("number");
      expect(typeof event.durable?.seq).toBe("number");
      expect(typeof event.data?.sessionID).toBe("string");
    }
    expect(events[0]?.type).toBe("session.inbox.enqueued");
    expect(events.at(-1)?.type).toBe("session.execution.succeeded");
    const seqs = events.map((event) => event.durable.seq as number);
    expect([...seqs].sort((a, b) => a - b)).toEqual(seqs);
  });

  test("failure samples carry the measured payload shapes", () => {
    const events = load("test/fixtures/p1-execution-samples.jsonl");
    expect(events.map((event) => event.type).sort()).toEqual([
      "session.execution.failed",
      "session.execution.interrupted",
    ]);
    const failed = events.find((event) => event.type === "session.execution.failed");
    expect(failed?.data?.error?.type).toBe("provider.no-route");
    const interrupted = events.find((event) => event.type === "session.execution.interrupted");
    expect(interrupted?.data?.reason).toBe("user");
  });

  test("the usage trace carries the measured token shape", () => {
    const events = load("test/fixtures/p4-usage.jsonl");
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(event.type).toBe("session.usage.updated");
      expect(typeof event.data?.tokens?.input).toBe("number");
      expect(typeof event.data?.tokens?.cache?.read).toBe("number");
      expect(event.durable).toBeUndefined();
    }
  });
  test("the P8 trace records prompt text as a user message with its own id", () => {
    const events = load("test/fixtures/p8-prompt-visibility.jsonl");
    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe("prompt-call");
    expect(events[0]?.payload.call).toBe("ok");
    expect(events[1]?.kind).toBe("context");
    const users = events[1]?.payload.users as { id: string; text: string }[];
    expect(users.some((user) => user.text === "PROBE_MARKER_7F3A")).toBe(true);
    expect(new Set(users.map((user) => user.id)).size).toBe(users.length);
    expect(events[1]?.payload.types).toContain("user");
  });
  test("the P7 trace keeps seq monotonic across two processes", () => {
    const events = load("test/fixtures/p7-seq-restart.jsonl");
    expect(events.length).toBe(8);
    expect(new Set(events.map((event) => event.payload.pid)).size).toBe(2);
    const seqs = events.map((event) => event.payload.seq);
    expect([...seqs].sort((a, b) => a - b)).toEqual(seqs);
  });
});
