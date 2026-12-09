# ralph-loop

## Responsibilities and boundaries

Owns the whole loop: entry parsing (the `/ralph` command and the `RALPH max=N` message prefix), per-session state, guards against re-entry and overspending, completion judging, and dispatch of the next iteration.

Does not own: other Claude Code hook events (`PreToolUse`, `PostToolUse`, `PreCompact`), transcript or plugin-format conversion, anything under `.claude/`, or a GUI. Those belong to other members of the `opencode-compat` family or are out of scope.

## Source of truth

- Behaviour, invariants and evidence obligations: [../requirements.md](../requirements.md).
- Host surface: [../../types/host.d.ts](../../types/host.d.ts), vendored from probes; the published plugin package is not a source (ADR-0007).
- Measured host behaviour: [../probes/p1-events.md](../probes/p1-events.md) and [../probes/p5-storage.md](../probes/p5-storage.md).

## Runtime path

1. A human message arrives as the registered `/ralph` command, or as text starting with `RALPH max=N`.
2. The entry step parses `max`, the completion promise, an optional verify command and the task body. The command path reads `input.prompt.text`; invalid input gets a usage reply and starts nothing.
3. The guard takes the lease `ralph:lease:<sessionID>` and writes state under `ralph:<sessionID>` in `ctx.storage`, with a `version`, the last handled `durable.seq` and a timestamp.
4. An execution event fires: `session.execution.succeeded`, `.failed` or `.interrupted`. The guard runs: duplicate sequence, lease, human interruption, iteration cap, token budget, wall-clock budget.
5. The judge inspects only `content[type === "text"]` of the last assistant turn. The promise must be the whole content of one of the last three non-empty text lines; an optional verify command must exit 0 within its timeout.
6. If the loop continues, the sender re-sends the original task through `ctx.session.synthetic`. If it stops, state goes terminal and one structured line is logged.

## State transitions

- `IDLE -> RUNNING(iteration=1)` when the entry step recognises a control line.
- `RUNNING -> FINISHED(done | max | budget | failed)` when the judge, a cap, or a failed execution stops the run.
- `RUNNING -> PAUSED` on `session.execution.interrupted`, or on a new human user message id, whichever arrives first.
- `RUNNING -> RUNNING(iteration+1)` when none of the above applies.
- `PAUSED | FINISHED -> IDLE` on a new entry or the 24-hour inactivity TTL on read.
- Any state -> `IDLE` on `/ralph-cancel`: the key is removed and one `cancelled` line is logged, with no terminal state persisted.

Only the guard writes state; every other step reads it.

## Constraints and failures

- Reasoning text never counts as completion. A false completion is a defect, not a tuning knob.
- A loop cannot start without `max`; there is no "unlimited" default.
- A duplicate `durable.seq` or a repeat of the judged message id never triggers a second send.
- `execution.failed` is a terminal failure, not another iteration; `execution.interrupted` pauses.
- Send failures fall back from `synthetic` to `prompt` to `FINISHED(failed)`, with a logged reason.
- Corrupt or old-version state is discarded with one log line; it is never repaired by guesswork.
- Storage is project-scoped and outlives the session. Keys are swept by TTL; cancelling removes the key explicitly.
- There is no compare-and-set. The single-driver lease can lose a race, so a duplicate send must be idempotent by `durable.seq`.
- The verify child is the only process this subsystem may spawn; it is killed on pause, cancel and cleanup.

## Verification

`bun test` and `tsc --noEmit`

Index: [README.md](./README.md). Rule tables: [code-standards.md](../code-standards.md).
