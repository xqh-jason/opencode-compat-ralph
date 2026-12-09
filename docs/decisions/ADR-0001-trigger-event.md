# ADR-0001 Trigger the loop on session.execution.succeeded

- Status: Accepted
- Scope: entry, guard; `src/host.ts`

## Background

A Claude Code Stop hook blocks session exit. OpenCode has no such interception: the loop can only act after a turn has ended. The official plugin docs still show `session.idle` as the trigger event.

## Decision

Trigger on `session.execution.succeeded` and read the session id from `ev.data.sessionID`.

## Alternatives

| Option | Cost |
|---|---|
| `session.idle` | Documented but absent in OpenCode 2.4.5; the handler never fires |
| Subscribe to text deltas and decide the turn is over ourselves | No completion boundary to observe; far more state to guess |

## Consequences

Each continuation costs one extra round trip instead of blocking the exit. The event name is re-verified on every OpenCode upgrade; if it disappears, the plugin fails at startup instead of idling silently.

## Status flow

Append-only. To overturn this decision, write a new ADR and mark this page `Superseded by ADR-XXXX`; never edit the decision text in place. Allowed values are Proposed, Accepted and Superseded.

Stages: [process.md](../process.md). Acceptance rows: [acceptance.md](../acceptance.md).
