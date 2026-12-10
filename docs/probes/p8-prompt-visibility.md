# P8 — prompt fallback visibility

| Item | Value |
|---|---|
| Date | 2026-12-10 |
| Host | OpenCode 2.4.5 |
| Method | probe plugin in `<project>/.opencode/plugins/`; one `opencode run --standalone --archived` |
| Trace | ../../test/fixtures/p8-prompt-visibility.jsonl |

## Question

Does text sent with `ctx.session.prompt` show up in `ctx.session.context()` as a user message? P6 answered this for `ctx.session.synthetic`, not for the fallback the loop uses when synthetic delivery fails.

## Method

A plugin subscribes to events. On the first `session.execution.succeeded` it calls `ctx.session.prompt({ sessionID, text: "PROBE_MARKER_7F3A", delivery: "queue" })` and logs the result. On the second `execution.succeeded` for the same session it logs the user entries and the full type sequence from `ctx.session.context({ sessionID })`.

```
PROBE_LOG=<out>.jsonl opencode run --standalone --archived --format json \
  -m opencode-go/deepseek-v4.1-flash "Reply with exactly: OK"
```

Reading context on the second turn means the observation happens after the prompted turn finished, not while it is queued.

## Result

- The prompt call returned `ok`.
- The user list grew from one entry to two: the original task and a new `PROBE_MARKER_7F3A` entry with a distinct message id.
- The type sequence is `user, assistant, idle, user, assistant, idle`.

Unlike synthetic sends, prompt text is visible as a user message. A loop using the fallback cannot assume its own send is absent from the user list; it must identify the message by the hint it appended. The guard does this by comparing normalized text and the full loop hint, and the human message id remains the pause signal.

## Limits

- One session, one marker, `delivery: "queue"`; no other delivery mode was measured.
- The host echoed the marker verbatim; no whitespace normalization was observed in this run.
