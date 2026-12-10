export const STATE_VERSION = 1;
export const STATE_TTL_MS = 24 * 60 * 60 * 1000;
/** Longer than the verify hard cap, so a verify cannot outlive the lease. */
export const LEASE_TTL_MS = 11 * 60 * 1000;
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
  tokens: number;
  wallMs: number;
  task: string;
  startedAt: number;
  updatedAt: number;
  tokensSoFar: number;
  tokenBase: number; // -1 until the first usage snapshot
  lastSeq: number;
  lastEventAt: number;
  lastJudgedId: string;
  lastUserID: string;
  awaitingFirstUser: boolean;
  lastSent: string;
  pending: number | null;
  degradeLogged: boolean;
}

export interface Lease {
  owner: string;
  until: number;
}

export interface Store {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  scan(input: { prefix: string }): Promise<{ entries: readonly { key: string; value: unknown }[] }>;
}

export const stateKey = (sessionID: string) => `ralph:${sessionID}`;
export const leaseKey = (sessionID: string) => `ralph:lease:${sessionID}`;
export const consumedKey = (sessionID: string) => `ralph:consumed:${sessionID}`;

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
  const shape = state
    && typeof state === "object"
    && typeof state.active === "boolean"
    && Number.isFinite(state.iteration) && state.iteration >= 1
    && Number.isFinite(state.max) && state.max >= 1
    && Number.isFinite(state.wallMs) && state.wallMs > 0
    && Number.isFinite(state.tokens) && state.tokens >= 0
    && typeof state.task === "string" && state.task.length > 0
    && typeof state.promise === "string" && state.promise.length > 0
    && Number.isFinite(state.startedAt)
    && Number.isFinite(state.updatedAt)
    && Number.isFinite(state.tokensSoFar) && state.tokensSoFar >= 0
    && Number.isFinite(state.tokenBase)
    && Number.isFinite(state.lastSeq) && state.lastSeq >= 0
    && Number.isFinite(state.lastEventAt) && state.lastEventAt >= 0
    && typeof state.lastJudgedId === "string"
    && typeof state.lastUserID === "string"
    && typeof state.awaitingFirstUser === "boolean"
    && typeof state.lastSent === "string"
    && (state.pending === null || (typeof state.pending === "number" && Number.isFinite(state.pending) && state.pending >= 1))
    && typeof state.degradeLogged === "boolean"
    && (state.verify === undefined || typeof state.verify === "string");
  if (!shape) {
    await store.remove(stateKey(sessionID));
    notice("discard", "corrupt-or-version");
    return null;
  }
  if (now - state.updatedAt > STATE_TTL_MS) {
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

export async function sweep(store: Store, now: number, notice: Notice): Promise<void> {
  const { entries } = await store.scan({ prefix: "ralph:" });
  for (const entry of entries) {
    if (entry.key.startsWith("ralph:lease:")) {
      const lease = entry.value as Lease | undefined;
      if (!lease || lease.until < now) await store.remove(entry.key);
      continue;
    }
    if (entry.key.startsWith("ralph:consumed:")) {
      const marker = entry.value as { at?: number } | string | undefined;
      const at = typeof marker === "object" && marker ? marker.at : undefined;
      if (typeof at !== "number" || now - at > STATE_TTL_MS) await store.remove(entry.key);
      continue;
    }
    const value = entry.value as State | undefined;
    if (!value || value.version !== STATE_VERSION) {
      await store.remove(entry.key);
      notice("discard", "sweep");
      continue;
    }
    if (now - value.updatedAt > STATE_TTL_MS) {
      await store.remove(entry.key);
      notice("discard", "sweep-ttl");
    }
  }
}