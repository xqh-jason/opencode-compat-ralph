# ADR-0006 Prefer the interruption event over message-id heuristics

- Status: Accepted
- Scope: guard; state shape

## Background

ADR-0003 chose message-id comparison because synthetic sends never appear in the user list. That solved false positives but not the case where a human interrupts execution without sending a message: the loop only notices on the next turn, after it has already queued a send. The 2.4.5 binary carries a `session.execution.interrupted` constant, which none of the earlier probes used.

## Decision

Pause on `session.execution.interrupted` first; keep the message-id comparison as a fallback for user messages that arrive without an interrupt event.

## Alternatives

| Option | Cost |
|---|---|
| Message id only (ADR-0003) | Misses interrupt-without-message; reacts one turn late |
| Interrupt event only | Misses human messages that arrive while no execution is running |

## Consequences

Two signals, one terminal state: both paths set `PAUSED` and clear `active` immediately. Probe P1 must prove the event fires and carries a session id; until then the fallback stays authoritative and the event path is behind the same test.

## Update (2026-12-09)

P1 is done: `session.execution.interrupted` fired with `reason: "user"` and the session id. The fallback stays as a belt for messages that arrive without an interrupt; it is no longer the authoritative path.

Status flow: this page supersedes ADR-0003. Append-only; overturn with a new ADR.
