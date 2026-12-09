# P1 — execution events, order and payloads

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 (`opencode --version`). The CLI launcher runs on Node v22; the spawned server reports `process.versions.node` 26.3.0 and Bun 1.4.4 (P2) |
| Method | Probe plugin in `<project>/.opencode/plugins/probe.ts`; `opencode run --standalone --archived -m opencode-go/deepseek-v4.1-flash "<prompt>"` |
| Artifact | [../../test/fixtures/p1-events.jsonl](../../test/fixtures/p1-events.jsonl) — one session, 12 events in order |
| Artifact | [../../test/fixtures/p1-execution-samples.jsonl](../../test/fixtures/p1-execution-samples.jsonl) — `failed` and `interrupted`, each from its own run |

## Event envelope

Observed shape:

```
{ id, created, type, durable?: { aggregateID, seq, version }, location?: { directory }, metadata?, data }
```

- `created` is a **number** (epoch milliseconds), not an ISO string.
- `location` is present on 10 of the 12 trace events, not on `execution.*`; `metadata` appeared on `session.instructions.updated`.
- `durable.seq` is a per-session monotonic counter. In the trace: `inbox.enqueued` 2, `execution.started` 3, `instructions.updated` 4, `inbox.delivered` 5, `renamed` 7, `step.started` 8, `step.first-token` 9, `text.started` 10, `text.ended` 11, `step.streamed` 12, `step.ended` 13, `execution.succeeded` 14. Seq 6 is missing because the trace is the captured slice, not a claim that the host emitted nothing.
- `durable.version` was 1 everywhere except `session.instructions.updated`, which carried 2.
- `durable` is **absent** on `usage.updated`, `text.delta`, `reasoning.delta` and `tool.progress`; those events cannot be de-duplicated by seq.

## Execution events, all four observed

| Event | `data` shape | Trigger used |
|---|---|---|
| `session.execution.started` | `{ sessionID }` | any prompt |
| `session.execution.succeeded` | `{ sessionID }` | a completed turn |
| `session.execution.failed` | `{ sessionID, error: { type, message } }` | `-m opencode-go/does-not-exist` produced `error.type = "provider.no-route"` |
| `session.execution.interrupted` | `{ sessionID, reason: "user" }` | `ctx.session.interrupt({ sessionID })` returned `{ interrupted: true }` |

`session.idle` did not appear in any stream.

## Order inside one turn

From the committed trace: `inbox.enqueued` → `execution.started` → `instructions.updated` → `inbox.delivered` → `renamed` → `step.started` → `step.first-token` → `text.started` → `text.ended` → `step.streamed` → `step.ended` → `execution.succeeded`.

Consequences for the loop:

- In other runs `usage.updated` arrived before `execution.succeeded`, but this trace contains no usage event. The budget check must therefore read the latest usage snapshot at the moment it runs and must not assume an event order.
- De-duplication keys on `durable.seq` for lifecycle events and on the message id for judging; `usage.updated` has no seq.
- `execution.failed` and `execution.interrupted` are not success; treating every `execution.*` event the same is the defect ADR-0006 fixes.

## Limits

- `text.delta` and `reasoning.delta` fired in these runs but their payloads are not in the committed trace.
- Tool events (`session.tool.*`) were observed in other runs in the same project; their payloads were not analyzed and no requirement depends on them yet.
- The trace is one run. It records what happened, not everything the host can emit.