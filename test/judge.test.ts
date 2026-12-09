import { describe, expect, test } from "bun:test";
import { judge, lastAssistant, promiseHit, textOf, type Runner } from "../src/lib/judge.ts";
import type { SessionMessage } from "../types/host";

const assistant = (text: string, reasoning = ""): SessionMessage => ({
  id: "a1",
  type: "assistant",
  content: [
    { type: "reasoning", text: reasoning },
    { type: "text", text },
  ],
});

const ok: Runner = async () => ({ code: 0, timedOut: false, output: "" });

describe("judging", () => {
  test("the promise must be a whole line among the last three non-empty lines", () => {
    expect(promiseHit("work\nRALPH_DONE", "RALPH_DONE")).toBe(true);
    expect(promiseHit("RALPH_DONE\nline\nline2", "RALPH_DONE")).toBe(true);
    expect(promiseHit("RALPH_DONE\na\nb\nc", "RALPH_DONE")).toBe(false);
    expect(promiseHit("done: RALPH_DONE", "RALPH_DONE")).toBe(false);
    expect(promiseHit("", "RALPH_DONE")).toBe(false);
  });

  test("reasoning text never counts", () => {
    const message = assistant("work", "RALPH_DONE");
    expect(textOf(message)).toBe("work");
    expect(promiseHit(textOf(message), "RALPH_DONE")).toBe(false);
  });

  test("the last assistant message wins, skipping idle entries", () => {
    const messages: SessionMessage[] = [
      { id: "a1", type: "assistant", content: [{ type: "text", text: "old RALPH_DONE" }] },
      { id: "i1", type: "idle" },
    ];
    expect(textOf(lastAssistant(messages))).toBe("old RALPH_DONE");
  });

  test("verify decides after the promise", async () => {
    expect((await judge({ text: "x", promise: "D", cwd: "/", runner: ok })).done).toBe(false);
    expect((await judge({ text: "D", promise: "D", cwd: "/", runner: ok })).done).toBe(true);
    expect((await judge({ text: "D", promise: "D", cwd: "/", verify: "true", runner: ok })).reason).toBe("verify");
    expect((await judge({ text: "D", promise: "D", cwd: "/", verify: "false", runner: async () => ({ code: 1, timedOut: false, output: "" }) })).done).toBe(false);
    expect((await judge({ text: "D", promise: "D", cwd: "/", verify: "sleep", runner: async () => ({ code: null, timedOut: true, output: "" }) })).reason).toBe("verify-timeout");
  });
});
