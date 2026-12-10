# Rule tables

These tables cover what a change contains, how it is tested, and when it is accepted. Rows that a command already enforces are not repeated: `test/spec-contract.test.ts`, `test/docs-contract.test.ts`, `test/fixtures.test.ts`, `tsc --noEmit` and the gate are the source for those. What is left needs judgment.

## What a change contains

| Criterion | Incident evidence |
|---|---|
| One change, one purpose; unrelated edits become another task brief. | |
| A change that touches a subsystem updates its page in the same change. | |
| A new decision is recorded under `docs/decisions/` instead of being argued in a code comment. | |

## Testing

| Criterion | Incident evidence |
|---|---|
| Every Locked acceptance row fails when the behaviour it claims is removed; prove it with a mutation or a focused assertion. | [LESSONS.md](../LESSONS.md) entry "Make every assertion able to fail" |
| The session is never sent a second time for the same turn; the proof is a duplicate `durable.seq` fixture. | |
| Interruption is proven twice: the event path and the new-user-message path. | |

## Acceptance criteria

| Criterion | Incident evidence |
|---|---|
| A loop always ends as `done`, `max`, `budget`, `failed` or `paused`, and cancel removes the state instead of persisting a sixth terminal. | |
| No run reaches iteration `max + 1`. | |
| State survives a restart, and corrupt state never blocks a new run. | |

## Conventions

- The incident-evidence column stays empty on purpose; the person who hit the incident fills in a path or a command afterwards.
- One fact, one place: other documents link here instead of copying rows.
- A rule promoted out of `LESSONS.md` points its evidence column at the original entry.
- The document budget lives in `scripts/check-docs.conf`; raise it only with the current file count and the reason in the same comment.
- Vendored tooling under `scripts/` keeps its original comments; the English-first rule covers documents and source, not the gate script's internal notes.

Entry point: [AGENTS.md](../AGENTS.md). Incident log: [LESSONS.md](../LESSONS.md).