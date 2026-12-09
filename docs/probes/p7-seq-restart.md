# P7 — `durable.seq` across a host restart

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 |
| Method | `test/probes/seq-logger.ts` logs every `session.execution.*` with `durable.seq` and `process.pid`; run a prompt, then resume the same session with a new `opencode run -s <sessionID>` process |
| Artifact | [../../test/fixtures/p7-seq-restart.jsonl](../../test/fixtures/p7-seq-restart.jsonl) |
| Commands | `opencode run --standalone --archived --format json -m opencode-go/deepseek-v4.1-flash "Reply with exactly: SEQ-A"`, then the same with `-s <sessionID>` and `... SEQ-B` |

## Result

Same session `ses_da5399f90ffe3jjzSFBnC7qoQw`, two server processes:

| Process | Sequence of `execution.*` seq |
|---|---|
| 45075 (first run) | started 3, succeeded 16, started 18, succeeded 28 |
| 45170 (resumed run) | started 30, succeeded 38, started 40, succeeded 50 |

The counter continued at 30 after the process restart; it did not reset. Each run produced two `execution.started`/`succeeded` pairs, which is why there are two pairs per process.

## Consequence

`durable.seq` is monotonic per session across a restart on this host, so the R5 seq check is safe on its own. The newer-`created` fallback stays as a belt for a reset counter, but this run does not exercise a reset. A future version that changes the event store must re-run this probe.