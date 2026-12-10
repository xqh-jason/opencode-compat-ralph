import type { SessionMessage } from "../../types/host";
import { loopHint } from "./entry.ts";
import type { State, Terminal } from "./state.ts";

export interface Cap {
  terminal: Terminal;
  reason: string;
}

export function capsHit(state: State, now: number): Cap | null {
  if (state.iteration >= state.max) return { terminal: "max", reason: "max" };
  if (now - state.startedAt >= state.wallMs) return { terminal: "budget", reason: "wall" };
  if (state.tokens > 0 && state.tokensSoFar >= state.tokens) return { terminal: "budget", reason: "tokens" };
  return null;
}

/** A duplicate is the same seq at or before the last one, and not newer by clock. */
export function isDuplicate(state: State, seq: number | undefined, created: number | undefined): boolean {
  if (typeof seq !== "number") return false;
  if (seq > state.lastSeq) return false;
  if (typeof created === "number" && created > state.lastEventAt) return false;
  return true;
}

export function lastUser(messages: readonly SessionMessage[]): SessionMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.type === "user") return message;
  }
  return undefined;
}

export interface InterruptCheck {
  paused: boolean;
  adopt?: string;
}

export function userMessageAfter(state: State, messages: readonly SessionMessage[]): InterruptCheck {
  const user = lastUser(messages);
  if (!user) return { paused: false };
  if (typeof user.text === "string") {
    const text = user.text.trim();
    // The fallback may be normalized by the host; this hint is unique to the loop.
    if (text === state.lastSent.trim()) return { paused: false, adopt: user.id };
    if (text.includes(loopHint(state.iteration, state.max, state.promise))) return { paused: false, adopt: user.id };
  }
  if (state.lastUserID === "" && state.awaitingFirstUser) return { paused: false, adopt: user.id };
  if (state.lastUserID === "") return { paused: true };
  return { paused: user.id !== state.lastUserID };
}