import type { SessionMessage } from "../../types/host";
import type { State, Terminal } from "./state.ts";

export function capsHit(state: State, now: number): Terminal | null {
  if (state.iteration >= state.max) return "max";
  if (now - state.startedAt >= state.wallMs) return "budget";
  if (state.tokens > 0 && state.tokensSoFar >= state.tokens) return "budget";
  return null;
}

export function isDuplicate(state: State, seq: number | undefined): boolean {
  return typeof seq === "number" && seq <= state.lastSeq;
}

export function lastUserID(messages: readonly SessionMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.type === "user") return message.id;
  }
  return "";
}

export function userMessageAfter(state: State, messages: readonly SessionMessage[]): boolean {
  const id = lastUserID(messages);
  return id !== "" && state.lastUserID !== "" && id !== state.lastUserID;
}
