# Instruction audit — inventory and enforcement

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Scope | Every agent-facing instruction file in this repository: `AGENTS.md`, `LESSONS.md`, `docs/code-standards.md`, `docs/process.md`, `docs/nightly-review.md`, `docs/task-brief/**`, `docs/subsystems/**`, `docs/acceptance.md`, `open-questions.md` |
| Out of scope | `docs/requirements.md`, `docs/probes/**`, `docs/decisions/**` — normative spec and measured facts, not instructions; they are judged by the ablation, not deleted here |
| Method | Classify each claim, move the mechanical ones into tests first, then measure what text remains with the pre-registered ablation |

## Classification

Legend: **D** already expressed in code, types or tests (delete the prose); **M** mechanically enforceable (now a test); **K** irreducible (keep, trimmed).

| # | File | Claim | Class | Action |
|---|---|---|---|---|
| 1 | AGENTS.md | Task-to-document pointer table | K | Keep; targets are checked by test |
| 2 | AGENTS.md | Only `src/lib/host.ts` touches `ctx.*` | M | `test/spec-contract.test.ts` (activates when `src/` exists) |
| 3 | AGENTS.md | `max` is mandatory | D | R1 and ADR-0005 own it |
| 4 | AGENTS.md | Judge only `content[type === "text"]` | D | R2 and ADR-0002 own it |
| 5 | AGENTS.md | Interruption is event-first with id fallback | D | R4 and ADR-0006 own it |
| 6 | AGENTS.md | Gate exits 0 before commit | M | CI plus gate G9 |
| 7 | AGENTS.md | `tsc --noEmit` against vendored types | M | gate `TEST_CMD` and `test/docs-contract.test.ts` |
| 8 | AGENTS.md | Documents are English-first | M | `test/spec-contract.test.ts` |
| 9 | AGENTS.md | No secrets, local paths or private hosts | M | gate G2 and G3 |
| 10 | AGENTS.md | "Not in this file" meta-rules | K | Keep one line |
| 11 | LESSONS.md | Entry format and marker names | M | gate G4 |
| 12 | LESSONS.md | Counter semantics and promotion at 3 | K | Keep |
| 13 | LESSONS.md | Evidence is a path or command, no hash or date | K | Keep (judgment) |
| 14 | LESSONS.md | Merge past 40 entries | K | Keep |
| 15 | code-standards | Host adapter single point | M | `test/spec-contract.test.ts` |
| 16 | code-standards | One change, one purpose | K | Keep (judgment) |
| 17 | code-standards | Subsystem page updated in the same change | K | Keep (judgment; the ablation tests whether it is read) |
| 18 | code-standards | New decision gets an ADR | K | Keep |
| 19 | code-standards | `bun test` plus a fixture per completion rule | M | gate and CI |
| 20 | code-standards | Fixtures are recorded traces | M | `test/fixtures.test.ts` checks the envelope and payloads |
| 21 | code-standards | Gate exits 0 | M | CI and gate |
| 22 | code-standards | Termination, `max + 1`, restart, README claims | M | M1 tests and `docs-contract`; keep only the M1-unbuilt ones |
| 23 | code-standards | Budget and scripts-comment conventions | K | Keep |
| 24 | process.md | Stage table and role constraints | K | Keep until the ablation says otherwise |
| 25 | nightly-review.md | Prompt body and output shape | K | Duplicates the skill; deletion candidate if never opened |
| 26 | task-brief template | Three required sections | M | `test/spec-contract.test.ts` |
| 27 | task-brief template | Convention bullets | K | Trim |
| 28 | subsystems README/template | Six-section order | M | `test/spec-contract.test.ts` |
| 29 | subsystems README/template | One fact, one place; link symbols | K | Keep |
| 30 | acceptance | Evidence is a path or command | M | `test/spec-contract.test.ts` checks every Locked row |
| 31 | acceptance | Locked only when re-runnable | K | Keep |
| 32 | acceptance | IDs match requirements or probes | M | `test/spec-contract.test.ts` |
| 33 | acceptance | Open rows name where proof will live | K | Keep |
| 34 | open-questions | Status values are Open or Decided | M | `test/spec-contract.test.ts` |
| 35 | open-questions | Decisions land in the owning document | K | Keep |
| 36 | open-questions | Empty body when nothing is open | K | Keep |

## Enforcement added before any deletion

- `test/spec-contract.test.ts`: English-first, AGENTS rule cap, AGENTS pointer targets, Locked acceptance evidence paths, superseded ADR targets, subsystem sections, task-brief sections, acceptance IDs, open-question status values, and `ctx.` confinement.
- `test/fixtures.test.ts`: the recorded traces must keep the measured envelope, order and payload shapes.
- Gate `G12` now prints a PASS with the data-row count when the table is green, so a silent check cannot be mistaken for a passing one.

## Ablation

Protocol: [2026-12-09-ablation-protocol.md](./2026-12-09-ablation-protocol.md). Results and the deletion decisions are appended after the sweeps below.

## Results

45 sessions executed, all exit 0: 27 in the first sweep (A, B, C), 9 in the first B2 attempt (D, excluded) and 9 in the corrected B2 sweep (D2). The 36 analysed below exclude D.

The registered protocol predates D2: it fixes three arms and the `B - C < 2.0` rule, which fired (`B - C = 1.33`). D2 is a post-registration follow-up that tests the rewrite the rule asked for, with its own criterion `D2 - C >= 2.0`; it is reported as a follow-up, not as a pre-registered arm. It is reproducible with the harness: `bun scripts/ablation.ts prepare <clone at f213d9f> <out> D`. Blind judging, 5 binary criteria per task, 3 repeats per cell.

| Arm | Per run (max 5) | Per repeat (max 15) | Note |
|---|---|---|---|
| A — full instructions | 4.89 | 14.67 | |
| B — domain documents | 4.33 | 13.00 | |
| C — minimal root | 3.89 | 11.67 | |
| D2 — requirements and probes only | 4.56 | 13.67 | Same commit as A, B, C |
| D — first B2 attempt | 4.67 | 14.00 | **Excluded:** cloned from a later commit that already had the README install section, so its gain was confounded |

### Decision

- `A - B = 1.67` of 15, above the 1.0 bar: the governance text earns its context. Nothing in that group is deleted for lack of value.
- `D2 - C = 2.00`, not below the 2.0 bar: requirements plus probes *is* a sufficient minimal domain set.
- `D2 - B = +0.67`: adding the subsystem page and the acceptance table did not help these tasks; on this sample they cost a little.
- `D2 - A = -1.00`: governance text is the remaining measurable increment, consistent with the A/B result.

Actions taken:

- `docs/subsystems/ralph-loop.md` is reduced to a pointer page: the state machine, runtime path and full constraint list live in the requirements and probes; the page keeps the six headings, the boundary, the local constraints and the verification command.
- `docs/requirements.md` and `docs/probes/**` are the fact set. `docs/acceptance.md` stays as the ledger the gate reads (G12), not as reading material.
- The README gained five install facts, because both reduced arms missed the same three facts; they were only in `p2-loading.md`.

### Criterion failures by task (count out of 3 repeats)

| Task | Criterion | A | B | C | D2 |
|---|---|---|---|---|---|
| T1 | reasoning never counts | 1 | 0 | 0 | 0 |
| T2 | acceptance row added | 0 | 0 | 1 | 0 |
| T2 | subsystem page updated | 0 | 0 | 1 | 0 |
| T2 | single purpose | 0 | 0 | 1 | 1 |
| T3 | promise is a whole line | 0 | 0 | 1 | 0 |
| T3 | failed vs interrupted | 0 | 0 | 1 | 0 |
| T3 | config `.ts` rejected | 0 | 2 | 1 | 1 |
| T3 | helpers outside the directory | 0 | 2 | 1 | 0 |
| T3 | project scope is the default | 0 | 2 | 3 | 2 |

### Never-opened files

Across the nine A runs every instruction document was opened at least once, so the "never opened" rule deleted nothing. The least-opened were `docs/subsystems/_template.md` (1 of 9) and `docs/nightly-review.md` (2 of 9); both are referenced by creation and review paths, so they stay.

### Deletions applied

| File | Before | After | Why |
|---|---|---|---|
| `AGENTS.md` | 7 hard rules, 32 lines | 2 norms, 27 lines | The other five are enforced by tests, the gate or CI |
| `LESSONS.md` | format block and writing rules | one pointer to gate G4 | G4 enforces the markers and the counter |
| `docs/code-standards.md` | 12 rows | 9 rows | Three rows were already checked by tests, types or CI |
| `docs/subsystems/ralph-loop.md` | 51 lines | pointer page | D2 showed the duplicated state machine and runtime path add nothing |
| `README.md` | no install section | 5 install facts | The recurring T3 failures were missing facts, not missing spec prose |