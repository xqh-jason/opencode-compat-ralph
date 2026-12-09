# P3 — command registration and the `execute` argument shape

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 |
| Method | `ctx.command.transform(editor => editor.add({ name, description, execute }))`, invoked through `ctx.session.command` |

## Results

- Registration succeeded; a `command.updated` event followed.
- Sending `/probe hello world` through `opencode run` did **not** call `execute`; the text was delivered to the model as an ordinary message.
- `ctx.session.command({ sessionID, command, arguments })` failed with `SchemaError(Missing key at ["name"])`; with `name` it failed with `SchemaError(Missing key at ["text"])`.
- `ctx.session.command({ sessionID, name, text })` called `execute` with:

```
{
  "sessionID": "ses_…",
  "prompt": { "text": "hello world" },
  "delivery": "steer"
}
```

## Consequences

- The `/ralph` entry registers through `ctx.command.transform`; the task body arrives as `input.prompt.text`.
- The command is not reachable from `opencode run` as a slash string in 2.4.5. The `RALPH max=N` message prefix stays the scriptable entry, and R1 must keep both.
- `delivery` is part of the execute input; the loop must not assume the command path and the prefix path hand it the same delivery mode.