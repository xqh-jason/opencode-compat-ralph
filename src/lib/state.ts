export const STATE_VERSION = 1;
export const STATE_TTL_MS = 24 * 60 * 60 * 1000;
export const LEASE_TTL_MS = 30 * 1000;
export const DEFAULT_WALL_MS = 30 * 60 * 1000;
export const DEFAULT_PROMISE = "RALPH_DONE";

export type Terminal = "done" | "max" | "budget" | "failed" | "paused";

export interface State {
  version: typeof STATE_VERSION;
  active: boolean;
  iteration: number;
  max: number;
  promise: string;
  verify?: string;
  tokens: number; // 0 disables the cap
  wallMs: number;
  task: string;
  startedAt: number;
  updatedAt: number;
  tokensSoFar: number;
  lastSeq: number;
  lastJudgedId: string;
  lastUserID: string;
  lastSent: string;
}

export interface Lease {
  owner: string;
  until: number;
}

export interface Store {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export const stateKey = (sessionID: string) => `ralph:${sessionID}`;
export const leaseKey = (sessionID: string) => `ralph:lease:${sessionID}`;

export interface Notice {
  (decision: string, reason: string): void;
}

export async function loadState(store: Store, sessionID: string, now: number, notice: Notice): Promise<State | null> {
  const raw = await store.get<unknown>(stateKey(sessionID));
  if (raw == null) return null;
  if (typeof raw !== "object" || (raw as State).version !== STATE_VERSION) {
    await store.remove(stateKey(sessionID));
    notice("discard", "corrupt-or-version");
    return null;
  }
  const state = raw as State;
  if (!state.active && now - state.updatedAt > STATE_TTL_MS) {
    await store.remove(stateKey(sessionID));
    notice("discard", "ttl");
    return null;
  }
  return state;
}

export async function saveState(store: Store, sessionID: string, state: State): Promise<void> {
  await store.set(stateKey(sessionID), state);
}

export async function removeState(store: Store, sessionID: string): Promise<void> {
  await store.remove(stateKey(sessionID));
  await store.remove(leaseKey(sessionID));
}

export async function acquireLease(
  store: Store,
  sessionID: string,
  owner: string,
  now: number,
  ttlMs = LEASE_TTL_MS,
): Promise<boolean> {
  const current = await store.get<Lease>(leaseKey(sessionID));
  if (current && current.owner !== owner && current.until > now) return false;
  await store.set(leaseKey(sessionID), { owner, until: now + ttlMs });
  return true;
}
