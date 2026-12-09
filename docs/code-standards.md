# Rule tables

Three tables cover what a change contains, how it is tested, and when it is accepted. Every row is a decidable statement; the incident-evidence column is filled in by whoever hit the incident.

## What a change contains

| Criterion | Incident evidence |
|---|---|
| Every OpenCode call is reached through `src/host.ts`; no other file names `ctx.` in a call position. | |
| A change touches one purpose; unrelated cleanups go into a separate task brief. | |
| Behaviour and its subsystem page are updated in the same change. | |
| A new decision is recorded under `docs/decisions/` instead of being argued in a code comment. | |

## Testing

| Criterion | Incident evidence |
|---|---|
| `bun test` passes, and every new completion rule ships with a fixture. | |
| `tsc --noEmit` passes against the vendored `types/host.d.ts`; no import from `@opencode-ai/plugin` for the plugin context. | |
| Every fixture is a recorded JSONL trace, not a hand-written event object. | |
| The completion promise is only accepted from `content[type === "text"]`, proven by a fixture where the promise appears in reasoning text only. | |
| Interruption is proven twice: once by `session.execution.interrupted`, once by a new user message id. | |
| `./scripts/check-docs.sh --dir .` exits 0. | |

## Acceptance criteria

| Criterion | Incident evidence |
|---|---|
| A loop always terminates: done, max, budget, paused or error, with one log line per outcome. | |
| No run reaches iteration `max + 1`. | |
| State survives a session restart, and a corrupt state file never blocks a new run. | |
| README first screen still carries the positioning statement and the "Unofficial" line. | |

## Conventions

- The incident-evidence column stays empty on purpose; the person who hit the incident fills in a path or a command afterwards.
- One fact, one place: other documents link here instead of copying rows.
- A rule promoted out of `LESSONS.md` points its evidence column at the original entry.
- The document budget lives in `scripts/check-docs.conf`; raise it only with the current file count and the reason written in the same comment.
- Vendored tooling under `scripts/` keeps its original comments; the English-first rule covers documents and source, not the gate script's internal notes.
- README statements about the loop are pinned by `test/docs-contract.test.ts`; changing a promise or interruption sentence means changing the test.

Entry point: [AGENTS.md](../AGENTS.md). Incident log: [LESSONS.md](../LESSONS.md).
