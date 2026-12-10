# opencode-compat-ralph

> Not a plugin bridge for OpenCode forks. Not a format converter. This re-plays Claude Code plugin hook semantics on OpenCode's native event model, one plugin at a time.
>
> Unofficial. Not affiliated with Anthropic or the OpenCode team.

`/ralph` re-feeds the same prompt into the same session until the model reports it is done, an iteration cap is reached, or you type something. It is a rewrite of the `ralph-loop` plugin's "Ralph Wiggum" loop for OpenCode's plugin API, not a translation of its files.

**Status:** pre-release. Eight host probes are recorded under [docs/probes/](./docs/probes/). The loop core (M1) and the evaluation set (M2) are in place; the GitHub sources are public and no npm package is published yet.

## Why a rewrite

The original loop is a Claude Code `Stop` hook: the script blocks session exit and returns the prompt again. OpenCode has no exit interception, no stdin JSON protocol and no JSONL transcript, so the mechanism cannot be carried over. The rebuild keeps the behaviour and replaces the plumbing:

| Original | Here |
|---|---|
| Declarative `hooks.json` | A TypeScript plugin module |
| Blocks session exit | Re-sends after the turn ends |
| Markdown state file parsed with `sed` and `awk` | `ctx.storage`, one record per session |
| `<promise>` matched anywhere in the transcript | Text-only judging; the promise must be the whole content of one of the last three non-empty lines |
| Iteration cap defaults to unlimited | `max` is mandatory |
| No budget | Iterations, tokens and wall clock |
| No interruption handling | Yields as soon as you type |

## Usage

```
/ralph max=5 promise="RALPH_DONE" <task>
RALPH max=5 <task>
```

- `max` is required and must be at least 1.
- The loop stops when the promise is the entire content of one of the last three non-empty lines of the assistant's text; after the promise appears, an optional `verify` command must also exit 0.
- Typing a new message pauses the loop instead of fighting you for the turn.
- `/ralph-cancel` clears the state.
- Every step logs one line, so the decision sequence of a finished run can be reconstructed from the log alone; the task text and verify command stay in the session record.

## Install (pre-release)

- Local install copies the plugin directory into `<project>/.opencode/plugins/`; every top-level `*.ts` file there is loaded as a plugin.
- Shared modules can live in a subdirectory such as `plugins/lib/`, or outside the directory; the loader does not recurse.
- A config `plugin` entry that points at a `.ts` file is rejected: `configured plugin path must be a directory`.
- Project scope is the default; the global copy loads but is not the recommended path yet.
- Package install is verified only in a clean-room dry-run on the author's machine (`scripts/clean-room.sh`), not from npm or on a clean host.

## How it works

```mermaid
flowchart LR
  E["entry<br/>/ralph or RALPH max=N"] --> S[("ctx.storage<br/>ralph:sessionID")]
  G["guard<br/>re-entry · interruption · caps"] --> J["judge<br/>text only · promise · verify"]
  EV["session.execution.succeeded"] --> G
  S --> G
  J -->|done| F["FINISHED"]
  J -->|not done| SEND["next iteration<br/>session.synthetic"] --> S
```

The loop lives in one subsystem; see [docs/subsystems/ralph-loop.md](./docs/subsystems/ralph-loop.md) for the state machine and failure paths.

## OpenCode facts this project depends on

These were measured on OpenCode 2.4.5 and are re-checked on every upgrade:

1. There is no `session.idle`. A turn ends with `session.execution.succeeded`.
2. `ctx.session.context()` takes a flat `{ sessionID }`, not the V1 client's nested path.
3. Assistant text and reasoning are interleaved in `content[]`; only `type === "text"` may be judged.
4. Messages sent with `ctx.session.synthetic` never show up in the user list, so interruption is detected by `session.execution.interrupted`, with a new user message id as the fallback. The `prompt` fallback does show up as a user message; the loop recognizes its own text by the hint it appends.

## Development

```
bun test
bun run eval
./scripts/check-docs.sh --dir .
```

Documents are English-first; the Chinese README is a translation and must not contain facts absent from this file. Process, rules and decisions live under `docs/`; start at [AGENTS.md](./AGENTS.md).

## License

MIT. The loop idea comes from Geoffrey Huntley's "Ralph Wiggum" technique; the original plugin is Anthropic's Apache-2.0-licensed `ralph-loop`, and the test-only oracle port derives from it (`NOTICE`, `LICENSE-APACHE`).