import { describe, expect, test } from "bun:test";
import { capsHit } from "../src/lib/guard.ts";
import type { State } from "../src/lib/state.ts";

const base: State = {
  version: 1, active: true, iteration: 1, max: 3, promise: "D", tokens: 10, wallMs: 1000,
  task: "t", startedAt: 0, updatedAt: 0, tokensSoFar: 0, tokenBase: -1, lastSeq: 0, lastEventAt: 0,
  lastJudgedId: "", lastUserID: "", awaitingFirstUser: false, lastSent: "", degradeLogged: false,
};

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
});
