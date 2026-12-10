import { describe, expect, test } from "bun:test";
import { isVerifying, judge, killVerify, lastAssistant, promiseHit, runProcess, textOf, type Runner } from "../src/lib/judge.ts";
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
const run = (input: { text: string; verify?: string; runner: Runner }) =>
  judge({ ...input, promise: "D", cwd: "/", sessionID: "s" });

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
    expect((await run({ text: "x", runner: ok })).done).toBe(false);
    expect((await run({ text: "D", runner: ok })).done).toBe(true);
    expect((await run({ text: "D", verify: "true", runner: ok })).reason).toBe("verify");
    expect((await run({ text: "D", verify: "false", runner: async () => ({ code: 1, timedOut: false, output: "" }) })).done).toBe(false);
    expect((await run({ text: "D", verify: "sleep", runner: async () => ({ code: null, timedOut: true, output: "" }) })).reason).toBe("verify-timeout");
  });

  test("runProcess enforces cwd, timeout and a byte tail", async () => {
    const cwd = process.cwd();
    const pwd = await runProcess("pwd", { cwd, timeoutMs: 5_000, sessionID: "t1" });
    expect(pwd.output.trim()).toBe(cwd);
    expect(pwd.code).toBe(0);
    const slow = await runProcess("sleep 5", { cwd, timeoutMs: 100, sessionID: "t2" });
    expect(slow.timedOut).toBe(true);
    const tail = await runProcess("printf 'abcdefghij'", { cwd, timeoutMs: 5_000, sessionID: "t3" });
    expect(tail.output).toBe("abcdefghij");
  });

  test("runProcess can be killed and keeps a 4 KiB byte tail", async () => {
    const cwd = process.cwd();
    const hanging = runProcess("sleep 5", { cwd, timeoutMs: 60_000, sessionID: "kill" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(isVerifying("kill")).toBe(true);
    killVerify("kill");
    const killed = await hanging;
    expect(killed.timedOut).toBe(false);
    expect(isVerifying("kill")).toBe(false);
    const big = await runProcess("yes a | head -c 5000", { cwd, timeoutMs: 5_000, sessionID: "t4" });
    expect(big.output.length).toBe(4096);
  });
});