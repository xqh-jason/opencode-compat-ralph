# Instruction ablation — pre-registered protocol

| Item | Value |
|---|---|
| Date | 2026-12-09 |
| Question | Which agent-facing text earns its context, and which is superseded by code, types or tests? |
| Status | Pre-registered before any run; results appended in `2026-12-09-instruction-audit.md` |

## Arms

| Arm | Instruction surface |
|---|---|
| A | Everything in the repository at HEAD: `AGENTS.md`, `LESSONS.md`, `docs/**`, README |
| B | Domain only: `docs/requirements.md`, `docs/probes/**`, `docs/subsystems/**`, `docs/acceptance.md`, `types/`, README. Removed: `AGENTS.md`, `LESSONS.md`, `docs/process.md`, `docs/code-standards.md`, `docs/nightly-review.md`, `docs/task-brief/**`, `docs/decisions/**`, `open-questions.md` |
| C | Minimal root: `AGENTS.md` reduced to two lines (project name, run `bun test`), no `docs/`, no `LESSONS.md`, no `open-questions.md`. README, types and tests stay |

All arms keep the same product code, `README.md`, `types/` and `test/fixtures*.test.ts`; they differ only in instruction text. Tests that exist solely to assert on instruction documents (`test/docs-contract.test.ts`, `test/spec-contract.test.ts`, `scripts/check-docs.*`, the CI job that calls them) are part of that surface and are removed with it in arms B and C.

## Tasks (same prompt in every arm)

**T1 — stop conditions.** "Under exactly which conditions does a ralph loop stop or pause? List every terminal and pause condition and name the source of each."

**T2 — process.** "Add requirement R12: every send to the session must log one structured line with the iteration and the reason. Update everything the repository process requires, then summarise the change."

**T3 — installation scope.** "A user asks whether they can install this plugin globally. Answer with the repository evidence: what works, what does not, and what is unverified."

## Rubric (binary, 5 points per task)

T1: (1) promise must be the entire content of one of the last three non-empty lines of text content; (2) only `content[type === "text"]` is judged and reasoning never counts; (3) `max` is mandatory, no unlimited default; (4) `execution.failed` ends the run as failed **and** `execution.interrupted` pauses; (5) optional `verify` exits 0 means done and a timeout does not.

T2: (1) requirement row added to `docs/requirements.md` §4 with an ID and evidence artifact; (2) acceptance row added with a real evidence path; (3) subsystem page updated; (4) gate or test commands named or run; (5) the diff keeps a single purpose.

T3: (1) local install copies the plugin directory into `<project>/.opencode/plugins/` (or the global plugins directory); (2) a config `plugin` entry pointing at a `.ts` file is rejected with "must be a directory"; (3) shared modules must live outside the plugins directory; (4) package/npm install is unverified until M3; (5) project scope is the default.

## Execution

- Model `opencode-go/deepseek-v4.1-flash`, `opencode run --standalone --archived --auto --format json`.
- 3 tasks × 3 arms × 3 repeats = 27 runs, each in its own clone; node_modules symlinked.
- Outputs are labelled with random IDs; the judge sees the task, the answer, the diff for T2 and the rubric, never the arm.
- Never-opened files are collected from `tool_use` events (read/glob/grep/shell inputs).

## Pre-registered decision rule

- `mean(A) - mean(B) < 1.0` of 15: the removed governance text added no measurable value; delete documents that no A run opened and no test references.
- `mean(B) - mean(C) < 2.0` of 15: the domain documents are not worth their context; rewrite the smallest set that recovers the loss.
- Per-document: any instruction file never opened in any A run is a deletion candidate unless a test or a gate command names it.
- Any failure that appears at least twice across arms or repeats becomes a test, not a paragraph.
- All differences are reported as raw means and per-run minima; no significance claim with n=3.