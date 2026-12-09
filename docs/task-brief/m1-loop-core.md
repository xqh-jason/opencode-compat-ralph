# M1 — loop core

One brief per change. If a section cannot be filled in, the work does not start.

## Scope

- In scope:
  - `src/host.ts`: the only module that touches the plugin context; implements the members in `types/host.d.ts`.
  - `src/state.ts`: versioned state, lease record, TTL on read, corrupt-state discard.
  - `src/entry.ts`: parse the registered `/ralph` command input and the `RALPH max=N` prefix into one state seed.
  - `src/guard.ts`: duplicate `durable.seq`, lease, interruption, iteration and budget caps.
  - `src/judge.ts`: text-only promise rule, optional verify child with timeout and kill.
  - `src/plugin.ts`: `setup`, event subscription, command registration, cleanup.
  - `test/fake-host.ts`: emulator with only the probed members, injected clock and id source, trace replay from `test/fixtures/`.
  - Invariant tests I1–I7, one per invariant, each written before the code that satisfies it.
  - The six fixtures named in `docs/acceptance.md` M1-01.
- Out of scope:
  - GUI panel, other Claude hook events, npm packaging, npm publishing.
  - The M2 evaluation set and the M3 clean-room install.
  - The navigation repository `xqh-jason/opencode-compat` (M3).
  - Changing any measured host fact in `docs/probes/`; those are append-only evidence.

## Acceptance

- I1–I7 each have a test that fails before the corresponding change and passes after it.
- Six fixtures pass: done, max, budget, paused, corrupt state, verify failure.
- A duplicated `durable.seq` produces zero additional sends.
- `execution.failed` ends the run as `failed`; `execution.interrupted` pauses before the next send.
- The verify child is killed on timeout, pause and cancel, and its exit code is logged.
- State older than 24 hours is ignored on read; corrupt state is discarded with one log line.
- `bun test`, `bun run typecheck` and `./scripts/check-docs.sh --dir .` all exit 0.

## Do not touch

- `docs/requirements.md` invariants and requirement IDs; a change needs an ADR first.
- `docs/probes/**`; measured facts are append-only, new measurements add a page or a version suffix.
- `scripts/check-docs.sh` gate logic, except a check that the spec itself requires.
- `README.md` positioning statement, `LICENSE`, and the event/command semantics recorded in `types/host.d.ts`.

## Conventions

- Anything out of scope that appears in the diff becomes its own brief.
- Accepted rows go into [acceptance.md](../acceptance.md), not only into the conversation.
- Criterion wording follows the three tables in [code-standards.md](../code-standards.md).