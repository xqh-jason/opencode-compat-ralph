# ralph-loop

## Responsibilities and boundaries

Owns entry parsing, the guard, the judge, the send path and per-session state for one loop. Does not own other Claude hook events, transcript conversion, anything under `.claude/`, or a GUI.

## Source of truth

Behaviour and invariants: [../requirements.md](../requirements.md) sections 2-6. Runtime state shape: `src/lib/state.ts`. Host surface: `types/host.d.ts`. Measured behaviour: [../probes/p1-events.md](../probes/p1-events.md) and [../probes/p5-storage.md](../probes/p5-storage.md).

## Runtime path

See requirements section 6. This page does not restate the sequence.

## State transitions

See invariants I1-I7 and requirements R4/R6. This page does not restate the machine.

## Constraints and failures

- Reasoning text never completes a run; a false completion is a defect, not a tuning knob.
- A loop cannot start without `max`.
- A duplicate `durable.seq` or a repeated judged message id never produces a second send.
- `execution.failed` ends the run; `execution.interrupted` pauses.
- The verify child is the only process this subsystem may spawn; it is killed on timeout, pause, cancel and plugin cleanup.
- Storage is project-scoped and outlives the session; keys are swept by TTL because session deletion does not remove them.

## Verification

`bun test`, `tsc --noEmit`, `bun run eval` and `./scripts/check-docs.sh --dir .`

Index: [README.md](./README.md). Rule tables: [code-standards.md](../code-standards.md).