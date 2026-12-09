# M1 — loop core

One brief per change. If a section cannot be filled in, the work does not start.

## Scope

- In scope:
  - `src/plugin.ts`: the plugin entry and the only file destined for `.opencode/plugins/`. Exports `default { id, setup }`; receives a host handle from `src/lib/host.ts` (it never names `ctx`); registers `/ralph` and `/ralph-cancel`; subscribes through the handle; returns cleanup that aborts the subscription and kills a running verify child.
  - `src/lib/host.ts`: the only module that names `ctx`. Implements the members in `types/host.d.ts`, including the R11 version gate on `ctx.app.version` (`2.4.x` only, otherwise one log line and no start).
  - `src/lib/state.ts`: `State` v1, the lease record `ralph:lease:<sessionID>`, TTL on read, corrupt-state discard.
  - `src/lib/entry.ts`: parse the `/ralph` command input (`input.prompt.text`) and the `RALPH max=N` prefix into one state seed. Grammar: `max` (required), `promise` (default `RALPH_DONE`), `verify`, `tokens` (0 disables, default), `wall` (default `30m`).
  - `src/lib/guard.ts`: duplicate `durable.seq`, duplicate judged message id, lease, interruption, iteration, token and wall-clock caps.
  - `src/lib/judge.ts`: text-only promise rule (whole line among the last three non-empty lines) and the section 5 verify contract.
  - `src/lib/sender.ts`: `synthetic` then `prompt` fallback, then `FINISHED(failed)`; idempotent per turn.
  - `src/lib/log.ts`: the R8 structured line, one per decision.
  - `test/fake-host.ts`: emulator with only the `ctx` members recorded in `p2-loading.md`, injected clock and id source, trace replay from `test/fixtures/`.
  - Invariant tests I1–I7, one per invariant, each written before the code that satisfies it.
  - The six fixtures named in `docs/acceptance.md` M1-01.
- Layout constraint (ADR-0008, P6): the loader reads `*.ts` directly in `.opencode/plugins/` and does not recurse. Packaging copies `src/plugin.ts` to `plugins/ralph.ts` and `src/lib/**` to `plugins/lib/**` (or outside the directory); only the top-level entry is loaded.
- Out of scope:
  - GUI panel, other Claude hook events, npm packaging and publishing.
  - The M2 evaluation set and the M3 clean-room install.
  - The navigation repository `xqh-jason/opencode-compat` (M3).
  - Changing any measured host fact in `docs/probes/**`; those are append-only evidence.
  - Restating requirements in the subsystem page; it stays a pointer page.

## Acceptance

- I1–I7 each have a test that fails before the corresponding change and passes after it.
- Six fixtures pass: done, max, budget, paused, corrupt state, verify failure.
- A duplicated `durable.seq` produces zero additional sends.
- `execution.failed` ends the run as `failed`; `execution.interrupted` pauses before the next send.
- The verify child is killed on timeout, pause and cancel, and its exit code is logged.
- State older than 24 hours is ignored on read; corrupt state is discarded with one log line.
- A 2.4.x `app.version` starts; any other version logs one line and does not start.
- `/ralph-cancel` removes the state key and logs one `cancelled` line.
- Every decision emits exactly one structured line matching the R8 schema, golden-tested.
- Token and wall-clock caps each end the run at the boundary and one step past it.
- `bun test`, `bun run typecheck` and `./scripts/check-docs.sh --dir .` all exit 0.

## Do not touch

- `docs/requirements.md` invariants and requirement IDs; a change needs an ADR first.
- `docs/probes/**`; measured facts are append-only, new measurements add a page or a version suffix.
- `scripts/check-docs.sh` gate logic, except a check that the spec itself requires.
- `docs/reviews/**`; the audit record is evidence, not a working note.
- `README.md` positioning statement, `LICENSE`, and the event/command semantics recorded in `types/host.d.ts`.

## Conventions

- Anything out of scope that appears in the diff becomes its own brief.
- Accepted rows go into [acceptance.md](../acceptance.md), not only into the conversation.
- Criterion wording follows the three tables in [code-standards.md](../code-standards.md).