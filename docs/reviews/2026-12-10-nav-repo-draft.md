# Navigation repository draft (not pushed)

Target: `xqh-jason/opencode-compat` `README.md`. This file holds the exact text to apply at M3; nothing here has been pushed.

## Replace the Layers table

```markdown
## Layers

| Layer | Package | Status |
|---|---|---|
| Ralph loop | [`opencode-compat-ralph`](https://github.com/xqh-jason/opencode-compat-ralph) | Available |
| Hooks bridge | `opencode-compat-hooks` | Planned |
| Skills | `opencode-compat-skills` | Planned |
| Commands | `opencode-compat-commands` | Planned |
| Agents | `opencode-compat-agents` | Planned |
| MCP config | `opencode-compat-mcp` | Planned |
```

## Keep the positioning statement unchanged

> Compatibility layers that replay Claude Code plugin semantics on OpenCode's native event model.
>
> Unofficial. Not affiliated with Anthropic or the OpenCode team.

## Replace the status line

```markdown
`opencode-compat-ralph` is available: `npm i -D opencode-compat-ralph`, then copy the plugin entry into
`.opencode/plugins/ralph.ts` with `lib/` beside it (the loader reads top-level files only).
See its README for the measured host contract and install limits. The remaining layers are planned.
```

## Do not

- Push, open a PR, or edit the remote repository.
- Add star counts, dates, or claims not backed by the project README.

## Resolution (2026-12-10)

Both repositories were made public and this draft was applied and pushed as `27c0b91`. The `npm i -D` line was replaced with the source-install path because npm publication was intentionally skipped.
