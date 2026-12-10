# Acceptance table

One row per invariant, probe and milestone sub-item. Behaviour requirements R1–R11 are exercised by the M1 test rows rather than duplicated here. "Evidence" points at a path or a runnable command; "Open" rows name where the proof will live.

| Requirement ID | How to verify | Evidence | Status |
|---|---|---|---|
| E8 | `./scripts/check-docs.sh --dir .` exits 0 | `scripts/check-docs.sh` | Locked |
| E9 | README first screen carries the positioning statement and the Unofficial line | `test/docs-contract.test.ts` | Locked |
| P1 | All four execution events observed with payloads | `docs/probes/p1-events.md`, `test/fixtures/p1-events.jsonl`, `test/fixtures/p1-execution-samples.jsonl` | Locked |
| P2 | Loading scope, entry form, runtime and import resolution measured | `docs/probes/p2-loading.md` | Locked |
| P3 | Command `execute` argument shape recorded | `docs/probes/p3-command.md` | Locked |
| P4 | Usage payload fields and event name recorded | `docs/probes/p4-usage.json`, `test/fixtures/p4-usage.jsonl` | Locked |
| P5 | Storage surface, scan form, persistence and cleanup measured | `docs/probes/p5-storage.md` | Locked |
| P6 | App version, loader depth, context payload and synthetic visibility measured | `docs/probes/p6-app-context.md` | Locked |
| P7 | `durable.seq` continued across a second process | `docs/probes/p7-seq-restart.md` | Locked |
| P8 | Prompt fallback text appears as a user message with a distinct id | `docs/probes/p8-prompt-visibility.md`, `test/fixtures/p8-prompt-visibility.jsonl` | Locked |
| E3 | The oracle agrees on the overlap and pins the intended divergence | `test/oracle/compare.test.ts` | Locked |
| I2 | Duplicate seq and replayed message id never produce a second send; a rejected prefix is consumed once | `test/loop.test.ts` | Locked |
| I4 | Reasoning text never completes a run | `test/judge.test.ts`, `test/fixtures/m1/done.json` | Locked |
| I5 | Both interruption paths stop sends; a pending resume yields to a new human message | `test/loop.test.ts` | Locked |
| I6 | No network; the only spawn is verify; ctx is confined | `test/spec-contract.test.ts` | Locked (static scan) |
| I7 | Missing usage degrades once and keeps the cap | `test/loop.test.ts` | Locked |
| I1 | Every run reaches a terminal within its caps | `test/loop.test.ts` | Open (model-based suite not built) |
| I3 | At most one steady driver; a race may cost one extra send | `test/loop.test.ts`, `test/state.test.ts` | Open (lease race needs a live two-instance run) |
| M1-01 | Six regression fixtures pass: done, max, budget, paused, corrupt state, verify failure | `test/loop.test.ts` | Locked |
| M1-02 | `session.execution.failed` ends the run as failed and never sends another iteration | `test/loop.test.ts` | Locked |
| M1-03 | A duplicate `durable.seq` never produces a second send | `test/loop.test.ts` | Locked |
| M1-04 | A 2.4.x version starts with both commands registered and one subscription; any other version logs one line and does not start | `test/host.test.ts` | Locked |
| M1-05 | Every decision emits one structured line matching the R8 schema | `test/log.test.ts` | Locked |
| M1-06 | `/ralph-cancel` removes the state and lease keys and logs one `cancelled` line | `test/loop.test.ts` | Locked |
| M1-07 | Token and wall caps stop at the boundary and pass one step before it | `test/guard.test.ts` | Locked |
| M1-08 | The verify child is killed on timeout and by killVerify; the captured tail is 4 KiB | `test/judge.test.ts` | Locked |
| M2-01 | Labelled evaluation set of at least 30 cases, 100% correct verdicts | `test/eval/cases.json`, `scripts/eval.ts` | Locked |
| M2-02 | The frozen two-provider corpus replays with 100% correct verdicts; a live provider run is a separate manual step | `scripts/eval.ts` | Locked |
| M3-01 | Clean-room install plus one scripted session in a fresh directory | `scripts/clean-room.sh` | Locked (dry-run) |
| M3-02 | Navigation repository lists this project with the same positioning statement and the source-install path | `gh api repos/xqh-jason/opencode-compat/contents/README.md` (pushed as `27c0b91`) | Open (npm intentionally unpublished) |

## Conventions

- Evidence is a path or a command, or both; a row without evidence is a row that is not done.
- A row flips to Locked only once its evidence can be re-run by someone else.
- A Locked row's evidence must fail when the behaviour it claims is removed; prove it with a mutation or a focused assertion.
- The requirement ID must match the requirements document or a probe so the two can be joined.
- "Open" rows name the path where proof will live; the path may not exist yet, which is exactly why the row is Open.
- `Locked (dry-run)` means the evidence ran on the author's machine only; it is not an external clean-host proof.

Entry point: [AGENTS.md](../AGENTS.md). Incident log: [LESSONS.md](../LESSONS.md).
