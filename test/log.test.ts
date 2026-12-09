import { describe, expect, test } from "bun:test";
import { encodeLine, makeLine } from "../src/lib/log.ts";

describe("structured log line", () => {
  test("keeps the golden field set and order", () => {
    const line = makeLine({ session: "s", iteration: 2, max: 5, decision: "send", reason: "iteration", tokens: 12, elapsedMs: 34 }, 0);
    expect(encodeLine(line)).toBe('{"ts":"1970-01-01T00:00:00.000Z","session":"s","iteration":2,"max":5,"decision":"send","reason":"iteration","tokens":12,"elapsedMs":34}');
    expect(Object.keys(line)).toEqual(["ts", "session", "iteration", "max", "decision", "reason", "tokens", "elapsedMs"]);
  });
});
