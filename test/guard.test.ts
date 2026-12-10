import { describe, expect, test } from "bun:test";
import { capsHit, userMessageAfter } from "../src/lib/guard.ts";
import type { State } from "../src/lib/state.ts";

const base: State = {
  version: 1, active: true, iteration: 1, max: 3, promise: "D", tokens: 10, wallMs: 1000,
  task: "t", startedAt: 0, updatedAt: 0, tokensSoFar: 0, tokenBase: -1, lastSeq: 0, lastEventAt: 0,
  lastJudgedId: "", lastUserID: "", awaitingFirstUser: false, lastSent: "", pending: null, degradeLogged: false,
};

describe("user messages after a send", () => {
  test("a host-normalized loop prompt is adopted, not paused", () => {
    const sent = "Fix task\n\n[ralph 2/3] Finish by printing D alone on the last line; do not print it early.";
    const state = { ...base, iteration: 2, lastSent: sent, lastUserID: "u0", awaitingFirstUser: false };
    const result = userMessageAfter(state, [
      { id: "u0", type: "user", text: "/ralph max=3 Fix task" },
      { id: "a1", type: "assistant", content: [] },
      { id: "u9", type: "user", text: sent + "\n" },
    ]);
    expect(result.paused).toBe(false);
    expect(result.adopt).toBe("u9");
  });

  test("a human message that merely starts with the loop tag pauses", () => {
    const state = { ...base, iteration: 2, lastUserID: "u0", awaitingFirstUser: false };
    const result = userMessageAfter(state, [{ id: "u2", type: "user", text: "[ralph 2/3] stop please" }]);
    expect(result.paused).toBe(true);
  });
});

describe("caps fire exactly at the boundary", () => {
  test("max", () => {
    expect(capsHit({ ...base, iteration: 2 }, 0)).toBeNull();
    expect(capsHit({ ...base, iteration: 3 }, 0)).toEqual({ terminal: "max", reason: "max" });
  });

  test("tokens", () => {
    expect(capsHit({ ...base, tokensSoFar: 9 }, 0)).toBeNull();
    expect(capsHit({ ...base, tokensSoFar: 10 }, 0)).toEqual({ terminal: "budget", reason: "tokens" });
  });

  test("wall", () => {
    expect(capsHit(base, 999)).toBeNull();
    expect(capsHit(base, 1000)).toEqual({ terminal: "budget", reason: "wall" });
  });
  test("max stays the terminal even one step past the cap", () => {
    expect(capsHit({ ...base, iteration: 4 }, 0)).toEqual({ terminal: "max", reason: "max" });
  });

  test("tokens=0 disables the token cap", () => {
    expect(capsHit({ ...base, tokens: 0, tokensSoFar: 10_000 }, 0)).toBeNull();
  });
});
