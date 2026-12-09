# P6 — app metadata, location, context payload and loader depth

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 |
| Method | probe plugin in `<project>/.opencode/plugins/`; one `opencode run --standalone --archived` |

## `ctx.app` is the version source

```
ctx.app = { name: "desktop", version: "2.4.5", channel: "latest" }
```

This is the measured source for the R11 version gate. `ctx.options` was empty in this project and `ctx.location` carried `{ directory, workspaceID, project }`.

## The plugins directory is scanned flat

A plugin placed at `.opencode/plugins/sub/recursion.ts` was **not** loaded; the same file shape in `.opencode/plugins/` is loaded. So the loader reads `*.ts` directly in the directory and does not recurse.

Consequence: helpers may live in a subdirectory of the plugins directory (`plugins/lib/`) or outside it; only the top-level files are treated as plugins.

## `ctx.session.context` payload

One short session returned three messages:

```
[ { type: "user",      keys: [id, time, text, files, type] },
  { type: "assistant", keys: [id, time, type, agent, model, content, finish, native, cost, tokens],
    content types: [reasoning, text] },
  { type: "idle",      keys: [id, time, type, outcome] } ]
```

The list can contain an `idle` entry, so a reader must filter by `type` rather than assume every element is a message.

## Synthetic sends stay out of the context

A plugin called `ctx.session.synthetic({ text: "SYNTHETIC-MARKER", delivery: "queue" })`, then waited for the next `execution.succeeded`. The assistant count went from 1 to 2, so the synthetic turn did execute, while the user list still contained only the original message. Interruption detection still needs the message-id fallback, but it will not trip on the loop's own synthetic sends.

## Limits

- One session, no tools; assistant tool parts were not observed here.
- `ctx.location.project` was not inspected in depth.