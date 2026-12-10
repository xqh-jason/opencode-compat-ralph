# opencode-compat-ralph — Requirements and Architecture Document

| Item | Content |
|---|---|
| Version | **v0.3 (depth pass)** |
| Date | 2026-12-09 |
| Status | Probes P1–P8 recorded; **M1 and M2 complete; clean-room dry-run verified; GitHub repositories public; npm publication intentionally skipped** |
| Project name | `opencode-compat-ralph` |
| Command | `/ralph`, plus the `RALPH max=N` message prefix for CI |
| Target | OpenCode 2.4.5 (CLI / TUI / desktop share one server) |
| Origin | Rewrite of `anthropics/claude-plugins-official/plugins/ralph-loop` (Apache-2.0) |
| Supersedes | v0.2, kept in git history; the Chinese v0.2 original is archived outside the repo |

This document states requirements, the evidence each one needs, and the probes that must run before implementation. A line without an evidence artifact is a wish, not a requirement.

## 0. What changed from v0.2

1. **Ground truth is triangulated.** No host fact enters the repo on the strength of documentation or a single run. Two of three sources must agree: the 2.4.5 binary's event constants, a committed trace, the installed typings.
2. **The published typings are stale and must not be trusted.** The package installed next to the CLI is `@opencode-ai/plugin@1.19.6` / `@opencode-ai/sdk@1.19.6`, while the CLI is `2.4.5`. Its `PluginContext` exposes `agent`, `aisdk`, `catalog`, `command`, `integration`, `plugin`, `reference`, `skill` — and none of `event`, `session`, `storage` or `tool`. Its SDK types still declare `session.idle`. Code compiles against it and fails at runtime.
3. **Both open questions are answered by measurement.** All four `session.execution.*` events were observed on 2.4.5, including `failed` (with an `error` object) and `interrupted` (with `reason: "user"`). Interruption therefore moves from a message-id heuristic to an event-first rule.
4. **The promise rule is unified.** v0.2 said "last line" in one place and "one of the last three lines" in another. One rule is stated below.
5. **Failure and idempotency get states and keys.** The v0.2 state machine had no failure terminal, and durable events were assumed to arrive exactly once.
6. **`verify` gets a contract.** v0.2 ran an arbitrary shell string with no timeout, working directory, output bound or trust rule.
7. **Evidence obligations are first-class.** Traces, a differential oracle, a clean-room install and type-checking are requirements, not nice-to-haves.
8. **Naming and marketing left the requirements.** They are decisions, not behaviour; they stay in git history.

## 1. The ground-truth rule

> A claim about the host may enter this repository only if it is reproduced from at least two of: the binary's event constants, a committed trace, the installed typings. Typings alone never count.

| Source | Proves | Cannot prove |
|---|---|---|
| Binary event constants | The name exists in this build | That the event is emitted, when, or with what payload |
| Committed trace | The event was emitted, in what order, with what payload | That the name is stable across builds |
| Installed typings | An authoring-time shape | Anything about 2.4.5 if the package version differs |

The extraction command is part of the contract and is re-run on every upgrade:

```sh
strings -a "$(readlink -f "$(which opencode)")" | grep -oE 'session\.[a-z.]+' | sort | uniq -c | sort -rn
```

## 2. Observed contract, OpenCode 2.4.5

Measured on the installed 2.4.5 binary on 2026-12-09. Counts are string occurrences, a proxy for registered constants. The four `execution.*` constants appear 11 to 19 times; other live constants can be lower (`usage.updated` = 3), so the count alone does not separate a real constant from a legacy string.

| Constant | Count | Status |
|---|---|---|
| `session.execution.started` | 11 | observed; `data = { sessionID }` |
| `session.execution.succeeded` | 19 | observed; `data = { sessionID }` |
| `session.execution.failed` | 18 | observed; `data = { sessionID, error: { type, message } }` |
| `session.execution.interrupted` | 19 | observed; `data = { sessionID, reason: "user" }` |
| `session.usage.updated` | 3 | observed; `data = { sessionID, cost, tokens: { input, output, reasoning, cache: { read, write } } }` |
| `session.usage.recorded` | 3 | not emitted in any observed run |
| `session.context` | 12 | observed |
| `session.synthetic` | 19 | observed |
| `session.inbox.enqueued` / `.delivered` | 7 | seven distinct constants; enqueued and delivered observed |
| `session.step.started` / `.ended` / `.failed` / `.first-token` / `.streamed` | 5 | five distinct constants, all observed; the live name is `first-token` |
| `session.tool.called` / `.success` / `.failed` / `.durable` / `.input.*` / `.progress` | 8 | eight distinct constants; payloads not analyzed |
| `session.text.started` / `.delta` / `.ended`, `session.reasoning.*` | — | observed; delta payloads are not in the committed trace |
| `session.idle` | 2 | **not an event constant**; treat as a legacy string unless P1 proves otherwise |

Consequences for the design:

- `session.execution.interrupted` is the primary interruption signal; the message-id comparison stays as a fallback for user messages that arrive without an interrupt.
- `session.execution.failed` needs a terminal state and a retry policy; v0.2 had neither.
- No requirement may name `session.idle`.
- Session lifecycle events carry `durable.seq`, monotonic per session; `usage.updated`, `text.delta`, `reasoning.delta` and `tool.progress` carry no `durable` field. De-duplicate on `durable.seq` where it exists.
- The envelope is `{ id, created, type, durable?: { aggregateID, seq, version }, location?: { directory }, metadata?, data }`; `created` is epoch milliseconds. `durable.version` was 1 except for `session.instructions.updated` (2).
- The version gate reads `ctx.app.version` (P6).
- Messages sent with `ctx.session.synthetic` do not appear in the context user list (P6); text sent with `ctx.session.prompt` does appear as a user message with its own id (P8).
- Plugin loading is flat: `.opencode/plugins/*.ts` are loaded, subdirectories are not (P6).
- Details: [probes/p1-events.md](./probes/p1-events.md), [probes/p2-loading.md](./probes/p2-loading.md), [probes/p4-usage.json](./probes/p4-usage.json), [probes/p5-storage.md](./probes/p5-storage.md), [probes/p6-app-context.md](./probes/p6-app-context.md).

## 3. Invariants

Violating any invariant is a release blocker, not a bug to schedule.

| ID | Invariant | Proof artifact |
|---|---|---|
| I1 | Every started loop ends within its caps as `done`, `max`, `budget`, `failed` or `paused`. | Model-based test over the guard and judge |
| I2 | A duplicated or replayed host event never produces a second send for the same turn. | Fixture with the same event id twice and the same assistant message id twice |
| I3 | At most one steady driver per session, even if the plugin is loaded twice (project and global). There is no compare-and-set, so this is a timestamped lease: a race may produce one extra send per turn, which the seq and message-id guards then suppress on later events but cannot undo. | Two-instance fixture sharing one storage directory |
| I4 | Judging reads only `content[type === "text"]`. Reasoning text can never complete, pause or budget a run. | Fixture whose reasoning contains the promise |
| I5 | A human interrupt or a new user message stops sending before the next iteration. | Interrupt fixture; send count must not increase after the event |
| I6 | No network calls, no writes outside session storage, no process spawn except a user-supplied `verify` command. | Static check over the source plus a test that asserts the spawn helper is the only one used |
| I7 | Cost is bounded even when usage data is missing: if the payload has no counters, the loop degrades to iterations plus wall clock and logs the degradation. It never becomes unbounded. | Fixture with an empty usage payload |

## 4. Behaviour requirements

| ID | Requirement | Evidence artifact |
|---|---|---|
| R1 | Entry accepts exactly two forms: the registered `/ralph` command, whose task body arrives as `input.prompt.text`, and a leading `RALPH` message. The grammar is `max` (mandatory), `promise` (default `RALPH_DONE`), `verify` (optional), `tokens=N` (0 disables the token cap, the default) and `wall=<duration>` (default `30m`), plus the task body. Anything else gets one usage reply and starts nothing; a rejected prefix message is consumed so its own reply cannot re-enter. | Parser table test, including rejecting `max=0`, `max=abc`, a bad `wall` and a control word inside the task body |
| R2 | Promise completion: the marker counts only when it is the entire content of one of the last three non-empty lines of the concatenated `text` parts of the final assistant message. | Fixtures: exact last line, line minus three, line minus four, marker with surrounding prose, marker in reasoning only |
| R3 | A `verify` command runs only after the promise is seen; exit 0 means done, anything else means continue. Its contract is section 5. | Fixture per exit path, plus a hung command test |
| R4 | Interruption: `session.execution.interrupted` pauses immediately; a new human user message id also pauses, including over a persisted pending resume. A paused loop sends nothing until a new entry. | Two fixtures, one per signal; assert zero sends |
| R5 | Idempotency: state records the last handled `durable.seq`, the event time and the last judged assistant message id. A repeat of the seq is ignored unless the event time is newer (a host restart may reset the counter); a repeat of the message id is always ignored. | Duplicate seq, replayed message id and reset-seq fixtures |
| R6 | Caps: iterations (`max`), tokens (`tokens`) and wall clock (`wall`), each with the formula in section 6. Reaching a cap ends the run with a reason that names it (`max`, `tokens` or `wall`). | Boundary tests at cap minus one, cap, cap plus one |
| R7 | State is versioned, discarded with one log line when corrupt, and ignored after a 24-hour inactivity TTL enforced on read. Storage has no atomicity guarantee beyond a single `set`, and deletion of the session does not delete its keys. Every field written by v1 is validated on read; old versions are not migrated before v1. | Corruption fixture, TTL fixture, two consecutive starts |
| R8 | Observability: every step emits one structured line with fields `ts`, `session`, `iteration`, `max`, `decision`, `reason`, `tokens`, `elapsedMs`. The exact schema is golden-tested. | Golden log fixture |
| R9 | Cancellation and cleanup: `/ralph-cancel` removes the state key and logs one `cancelled` line (no persisted terminal state); the plugin's returned cleanup unsubscribes and kills a running `verify` child; stale keys are swept by TTL because session deletion does not remove them. | Cancel fixture; cleanup fixture; storage scan after session delete |
| R10 | Packaging: the entry file is copied to `<project>/.opencode/plugins/ralph.ts` (or the global plugins directory) and exports `default { id, setup }`. The loader is flat, so helpers go in a subdirectory such as `plugins/lib/` or outside the directory; only top-level `*.ts` files are loaded. | P2 and P6 transcripts plus an install test in a clean directory |
| R11 | Startup reads `ctx.app.version` and accepts the 2.4.x family only; on mismatch it logs one line and refuses to start rather than running untested. | P6 transcript plus a stubbed `app.version` test |

## 5. `verify` contract

- The command is supplied by the human on the entry line. It is never assembled from model text, file contents or tool output.
- Working directory: the session's workspace root. Shell: the host's shell, exactly one `sh -c` level, no interpolation of model text.
- Timeout: 120 seconds by default, hard cap 600. On timeout the child is killed and the run continues with reason `verify-timeout`.
- Output: the last 4 KiB of combined stdout and stderr is captured; the log line carries a 200-character excerpt. Nothing is sent back to the model automatically, and verify output may contain secrets, so keep secrets out of the command.
- Exit code 0 means done. Any other code, signal or timeout means continue, with the code logged.
- At most one `verify` child per session; it is killed on cancel, on pause and on plugin cleanup.

## 6. Cost accounting

- Counters are per session and reset on a new entry: input tokens, output tokens, and cached-read tokens when the payload carries them.
- Source: `session.usage.updated`; `session.usage.recorded` was not emitted in any observed run (P4).
- The token cap compares the sum of input plus output against the `tokens` entry value; `0` disables the cap. Cached reads are reported and not counted. The first snapshot after the entry becomes the baseline, so earlier turns are not charged to this loop.
- Wall clock is elapsed time from `startedAt`, not CPU time. A restart with a live state resumes the count from the persisted `startedAt`.
- If the payload shape is unreadable, I7 applies: log once and continue on iterations plus wall clock.

## 7. Evidence obligations

| ID | What must exist | Why it counts as proof |
|---|---|---|
| E1 | Every fixture is a recorded JSONL trace from a real session, committed under `test/fixtures/`, replayed by the fake host. | Proves behaviour against the real event shape rather than a hand-written idea of it |
| E2 | A fake host that implements only the `ctx` surface recorded in `p2-loading.md`, with an injected clock and an injected id source. | Makes tests deterministic and model-free |
| E3 | A differential oracle: the original plugin's promise logic, driven by the same fixtures, must produce the same verdict. | An independent implementation of the same rule |
| E4 | Vendored types in `types/host.d.ts`, authored from the probe output, plus `tsc --noEmit` in the check command. No import from the skewed package. | Compile-time proof against the contract we actually measured |
| E5 | A clean-room install: `npm pack`, install into a fresh temporary directory, run one scripted session, assert the R8 log lines. | Proves packaging without this machine's state |
| E6 | An independent review session runs the nightly-review prompt and files findings with evidence pointers. | A second reader, not the author |
| E7 | The host probe output for each OpenCode version is committed, and an upgrade is a diff against it. | Turns an upgrade into a reviewable change instead of a surprise |
| E8 | The local gate exits 0 before every commit. | The only mechanical check that links, paths and budgets hold |
| E9 | The README positioning statement and the loop rules stay pinned by `test/docs-contract.test.ts`. | User-facing claims cannot drift from the spec unnoticed |

## 8. Probes (M1 gate)

Each probe is a script plus a committed output artifact. A prose answer does not count.

| ID | Question | Artifact | Status |
|---|---|---|---|
| P1 | Which execution events fire, in what order, with what payload — including `failed` and `interrupted`? | [probes/p1-events.md](./probes/p1-events.md), [../test/fixtures/p1-events.jsonl](../test/fixtures/p1-events.jsonl) | Done |
| P2 | Loading scope, entry form, runtime and relative imports | [probes/p2-loading.md](./probes/p2-loading.md) | Done |
| P3 | `execute` argument shape for a registered command | [probes/p3-command.md](./probes/p3-command.md) | Done |
| P4 | Usage payload fields and the live event name | [probes/p4-usage.json](./probes/p4-usage.json) | Done |
| P5 | Storage atomicity, compare-and-set, cleanup, concurrent writers | [probes/p5-storage.md](./probes/p5-storage.md) | Done |
| P6 | App version, loader depth, context payload, synthetic visibility | [probes/p6-app-context.md](./probes/p6-app-context.md) | Done |
| P7 | `durable.seq` across a host restart | [probes/p7-seq-restart.md](./probes/p7-seq-restart.md) | Done |
| P8 | Prompt fallback appears in the context user list | [probes/p8-prompt-visibility.md](./probes/p8-prompt-visibility.md), [../test/fixtures/p8-prompt-visibility.jsonl](../test/fixtures/p8-prompt-visibility.jsonl) | Done |

All eight probes ran against OpenCode 2.4.5: P1–P7 on 2026-12-09, P8 on 2026-12-10. They are reproducible with a probe plugin in `<project>/.opencode/plugins/` and `opencode run --standalone`; each page records the exact commands.

## 9. Acceptance ladder

| Milestone | Exit criterion |
|---|---|
| M1 | Probes done (P1–P7) and each invariant I1–I7 is covered by a named test; `bun test`, `tsc --noEmit` and `./scripts/check-docs.sh --dir .` all exit 0 |
| M2 | A labelled evaluation set of at least 30 cases with expected verdicts and a runner; 100% correct, and every miss becomes a `LESSONS.md` entry before the next run |
| M3 | Clean-room install (E5) on a machine that never had the repo; every README claim backed by a test or an E-artifact; the navigation repository lists this project with the same positioning statement |

Acceptance rows `E8` and `E9` are defined in section 7; `M1-xx`, `M2-xx` and `M3-xx` are sub-items of the milestones above.

## 10. Non-goals

- N1 No general Claude plugin format converter; hook semantics cannot be translated directly.
- N2 No `PreToolUse`, `PostToolUse` or `PreCompact` support; that belongs to the `opencode-compat-hooks` sibling.
- N3 No takeover of `.claude/`, no edits to existing user configuration.
- N4 No GUI panel; the desktop GUI extension is a separate interface.
- N5 No claim of emulating "block the exit". The honest behaviour is "continue right after the turn ends".

## Appendix A: Naming and family

Navigation repository: `xqh-jason/opencode-compat` (public; the npm package is intentionally unpublished, so the navigation page uses the source-install path). Naming is otherwise unchanged from v0.2 and kept in git history: `opencode-compat-<target>` family, `opencode-compat-ralph` for this project, no npm scope, project-scoped install by default, MIT. Collision checks were measured on 2026-12-09 and recorded in the v0.2 revision.