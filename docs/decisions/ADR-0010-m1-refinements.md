# ADR-0010 Refine the M1 contract after review

- Status: Accepted
- Scope: guard, judge, log, state; requirements R5, R6, R8 and section 6

## Background

The M1 review found five places where the written contract and the implemented behaviour had to be reconciled. Editing the requirements silently would make the spec a description of the code instead of a decision record.

## Decision

1. A repeated `durable.seq` is ignored unless the event time is newer, so a host restart that resets the counter does not freeze the loop; a repeated assistant message id is always ignored.
2. A budget stop names its cause in `reason` (`wall` or `tokens`), not only in `decision`.
3. The structured line carries `ts` in addition to the R8 fields.
4. `tokensSoFar` baselines at the first usage snapshot after the entry, because the payload is a cumulative session total.
5. The verify child is killed on timeout, pause, cancel and cleanup, and its output tail is truncated by bytes to 4 KiB.

## Alternatives

| Option | Cost |
|---|---|
| Edit R5/R6/R8 without a record | The spec becomes a description of the code; the next review cannot tell a decision from a drift |
| Keep the original wording and change the code | Loses the restart mitigation and the distinct cap reasons |

## Consequences

The requirements and this ADR must change together. A restart-reset probe is still missing; it is tracked in [open-questions.md](../../open-questions.md).

Status flow: append-only; overturn with a new ADR.
