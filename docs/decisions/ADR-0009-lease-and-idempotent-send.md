# ADR-0009 Use a lease plus idempotent sends instead of a lock

- Status: Accepted
- Scope: guard; state; storage keys

## Background

P5 measured `ctx.storage` as a project-scoped key-value store with `get/set/remove/scan` only: no compare-and-set, no transaction, no TTL, and session deletion does not remove keys. Two plugin instances (project plus global) can therefore both drive the same session, and a naive "am I the owner" read-then-write check has a race window.

## Decision

Write a lease record `{ owner, expiresAt }` under `ralph:lease:<sessionID>`, re-read it, and treat the newest unexpired record as the driver. Accept that two instances may both win one window. Make the send idempotent: state carries the last handled `durable.seq`, so a duplicate send is inert rather than a second iteration.

## Alternatives

| Option | Cost |
|---|---|
| In-memory `Set` (the M0 spike) | Protects one process only; two scopes still double-drive |
| No lock at all | Every upgrade with both scopes installed doubles the loop |
| Compare-and-set | The API does not offer it |

## Consequences

Correctness no longer depends on winning the race, only on the send being repeat-safe. Lease expiry is a policy value that must appear in the state and the log. A stale lease is cleaned by the same TTL sweep as the loop state.

Status flow: append-only; overturn with a new ADR.
