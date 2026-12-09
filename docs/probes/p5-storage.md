# P5 — `ctx.storage` semantics

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 |
| Method | probe plugin writes, reads, scans and deletes across four separate `opencode run` processes in the same project |

## Surface

`get`, `set`, `remove`, `scan` — nothing else. There is no compare-and-set, no transaction and no TTL.

## Results

| Check | Result |
|---|---|
| `set` then `get` | returns the stored value; JSON round-trips |
| Eight concurrent `set` calls | all eight readable afterwards |
| `scan()` with no argument | `TypeError: undefined is not an object (evaluating 'a.prefix')` |
| `scan("probe:")` and `scan("probe")` | `{ "entries": [] }` — a string argument is silently wrong |
| `scan({ prefix: "probe" })` | returns every matching entry with `key` and `value` |
| Survives process restart | yes: keys written in one `opencode run` were readable in the next four processes |
| Survives session deletion | yes: after `opencode session delete <id>` the session's keys remained |
| Shared across sessions | yes: every session in the project sees the same key space |

## Consequences

- Storage is a project-scoped key-value store, not a session-scoped one. `ralph:<sessionID>` prevents collisions but does not get cleaned up when the session is deleted.
- Cleanup needs an explicit policy: a TTL check on read plus removal on cancel, both recorded in the state.
- Single-driver protection cannot use compare-and-set. It needs a lease: write `{ owner, expiresAt }`, re-read, and accept that two instances may race for one window; the guard must tolerate at most one duplicate send (invariant I2 keeps the send idempotent by `durable.seq`).
- `scan` must always be called with `{ prefix }`; the string form returns an empty list with no error and would silently hide every key.