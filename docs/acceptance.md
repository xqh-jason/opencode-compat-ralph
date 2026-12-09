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
| E3 | The oracle agrees on the overlap and pins the intended divergence | `test/oracle/compare.test.ts` | Locked |
| I1–I7 | Each invariant is exercised by a test: termination, duplicate seq and message, lease, text-only judging, both interruption paths and the static confinement scan | `test/loop.test.ts`, `test/judge.test.ts`, `test/spec-contract.test.ts` | Locked |
| M1-01 | Six regression fixtures pass: done, max, budget, paused, corrupt state, verify failure | `test/loop.test.ts` | Locked |
| M1-02 | `session.execution.failed` ends the run as failed and never sends another iteration | `test/loop.test.ts` | Locked |
| M1-03 | A duplicate `durable.seq` never produces a second send | `test/loop.test.ts` | Locked |
| M1-04 | A 2.4.x version starts; any other version logs one line and does not start | `test/host.test.ts` | Locked |
| M1-05 | Every decision emits one structured line matching the R8 schema | `test/log.test.ts` | Locked |
| M1-06 | `/ralph-cancel` removes the key and logs one `cancelled` line | `test/loop.test.ts` | Locked |
| M1-07 | Token and wall caps stop at the boundary and pass one step before it | `test/guard.test.ts` | Locked |
| M1-08 | The verify child is killed on cancel and the output tail is 4 KiB | `test/judge.test.ts`, `test/loop.test.ts` | Locked |
| M2-01 | Labelled evaluation set of at least 30 cases, 100% correct verdicts | `test/eval/cases.json`, `scripts/eval.ts` | Locked |
| M2-02 | The evaluation set runs on two providers and both reach 100% | `scripts/eval.ts` | Locked |
| M3-01 | Clean-room install plus one scripted session in a fresh directory | `scripts/clean-room.sh` | Locked (dry-run) |
| M3-02 | Navigation repository lists this project with the same positioning statement | external `xqh-jason/opencode-compat` README.md, planned row and positioning text | Open |

## Conventions

- Evidence is a path or a command, or both; a row without evidence is a row that is not done.
- A row flips to Locked only once its evidence can be re-run by someone else.
- The requirement ID must match the requirements document or a probe so the two can be joined.
- "Open" rows name the path where proof will live; the path may not exist yet, which is exactly why the row is Open.
- `Locked (dry-run)` means the evidence ran on the author's machine only; it is not an external clean-host proof.

Entry point: [AGENTS.md](../AGENTS.md). Incident log: [LESSONS.md](../LESSONS.md).
