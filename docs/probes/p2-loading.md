# P2 — how OpenCode 2.4.5 loads a plugin

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Host | OpenCode 2.4.5 |
| Method | probe plugins plus `opencode run --standalone --print-logs --log-level debug` |

## Results

| Case | Result |
|---|---|
| `<project>/plugins/*.ts` | not loaded |
| `<project>/.opencode/plugins/*.ts` | loaded, one entry per file |
| `~/.config/opencode/plugins/*.ts` | loaded (the global scope) |
| Project config `"plugin": ["file:///…/probe.ts"]` | rejected: `configured plugin path must be a directory` (literal example, not a path claim) <!-- checkdocs:allow: shows the rejected form verbatim --> |
| Relative import `import { note } from "./helper.ts"` inside a plugin | resolved |
| A helper file placed in the plugins directory | loaded as a plugin and failed: `Plugin must export a default definition with an id and an effect or setup function` |

## Runtime

- Server process is spawned as `opencode.exe serve --stdio --port 0`.
- `typeof Bun === "object"`, `process.versions.bun = "1.4.4"`, `process.versions.node = "26.3.0"`.
- The plugin context exposed: `app`, `location`, `options`, `agent`, `aisdk`, `command`, `credential`, `event`, `experimental`, `generate`, `model`, `provider`, `integration`, `mcp`, `permission`, `plugin`, `reference`, `rpc`, `skill`, `storage`, `tool`, `vcs`, `websearch`, `worktree`, `session`, `shell`.
- `ctx.storage` exposes `get`, `set`, `remove`, `scan`.
- `ctx.session` exposes `hook`, `list`, `create`, `get`, `remove`, `switchAgent`, `switchModel`, `prompt`, `generate`, `command`, `compact`, `synthetic`, `interrupt`, `update`, `move`, `wait`, `context`, `form`, `instructions`.
- `ctx.command` exposes `list`, `transform`, `reload`.
- `ctx.event.subscribe({ signal })` returns an async iterable of events; the probe consumed it for every run, which is how P1 was recorded.

## Consequences

- Packaging (R10) is directory scoped, not file scoped: the installed plugin directory must be copied to `<project>/.opencode/plugins/` or the global plugins directory.
- Shared modules must live outside the plugins directory, or the loader treats them as plugins and logs a load error.
- Only `durable`/`event`/`session`/`storage`/`command` members are vendored in `types/host.d.ts`; everything else exists but is out of scope until a requirement needs it.