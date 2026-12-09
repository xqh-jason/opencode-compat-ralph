import { describe, expect, test } from "bun:test";
import { STATE_TTL_MS, acquireLease, leaseKey, loadState, stateKey, type State } from "../src/lib/state.ts";

const store = () => {
  const map = new Map<string, unknown>();
  return {
    map,
    get: async <T,>(key: string) => map.get(key) as T | undefined,
    set: async (key: string, value: unknown) => {
      map.set(key, value);
    },
    remove: async (key: string) => {
      map.delete(key);
    },
  };
};

const state = (overrides: Partial<State> = {}): State => ({
  version: 1, active: true, iteration: 1, max: 3, promise: "D", tokens: 0, wallMs: 1000,
  task: "t", startedAt: 0, updatedAt: 0, tokensSoFar: 0, lastSeq: 0, lastJudgedId: "", lastUserID: "", lastSent: "",
  ...overrides,
});

describe("state", () => {
  test("corrupt state is discarded with a notice", async () => {
    const s = store();
    await s.set(stateKey("x"), "not-json");
    const notices: string[] = [];
    expect(await loadState(s, "x", 10, (d, r) => notices.push(d + ":" + r))).toBeNull();
    expect(notices).toEqual(["discard:corrupt-or-version"]);
    expect(s.map.has(stateKey("x"))).toBe(false);
  });

  test("a wrong version is discarded", async () => {
    const s = store();
    await s.set(stateKey("x"), { ...state(), version: 2 });
    expect(await loadState(s, "x", 10, () => {})).toBeNull();
  });

  test("an inactive state older than the TTL is discarded, an active one is kept", async () => {
    const s = store();
    await s.set(stateKey("x"), state({ active: false, updatedAt: 0 }));
    expect(await loadState(s, "x", STATE_TTL_MS + 1, () => {})).toBeNull();
    await s.set(stateKey("y"), state({ active: true, updatedAt: 0 }));
    expect(await loadState(s, "y", STATE_TTL_MS + 1, () => {})).not.toBeNull();
  });

  test("the lease yields to a live owner and expires", async () => {
    const s = store();
    expect(await acquireLease(s, "x", "a", 100, 50)).toBe(true);
    expect(await acquireLease(s, "x", "b", 120, 50)).toBe(false);
    expect(await acquireLease(s, "x", "b", 200, 50)).toBe(true);
    expect((s.map.get(leaseKey("x")) as { owner: string }).owner).toBe("b");
  });
});
