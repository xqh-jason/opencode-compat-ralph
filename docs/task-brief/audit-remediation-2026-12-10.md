# audit-remediation-2026-12-10

One brief per change. This closes the fifth audit pass without changing the published behaviour contract beyond the decisions recorded in ADR-0011 and ADR-0012.

## Scope

- In scope: `src/lib/engine.ts`, `src/lib/guard.ts`, `src/lib/state.ts`, `package.json`, `test/loop.test.ts`, `test/guard.test.ts`, `test/state.test.ts`, `test/host.test.ts`, `test/docs-contract.test.ts`, `docs/acceptance.md`, `docs/requirements.md`, `docs/subsystems/ralph-loop.md`, `docs/decisions/ADR-0011-rejected-prefix-consumption.md`, `docs/decisions/ADR-0012-pending-resume-yields.md`, `LESSONS.md`, `docs/code-standards.md`
- In scope: consume a rejected prefix entry once; parse an entry before killing a verify or removing a lease; keep the prompt-fallback and human-tag checks from misclassifying each other; let a new human message win over a pending resume; validate every written state field on read; ship NOTICE and LICENSE-APACHE in the npm tarball
- Out of scope: the probe fixtures, the differential oracle, the eval corpus, the clean-room script and any README positioning claim

## Acceptance

- `bun test` passes, including one regression test per behaviour bullet above
- `bun run typecheck` exits 0 and `bun run eval` reports `failed=0`
- `./scripts/check-docs.sh --dir .` exits 0 with `fail=0`
- `npm pack --dry-run --json` lists both `NOTICE` and `LICENSE-APACHE`
- Every Locked acceptance row changed by this brief has an assertion that fails when the new behaviour is removed

## Do not touch

- `test/fixtures/**`
- `test/eval/cases.json`
- `scripts/clean-room.sh`
- `docs/probes/**`

## Conventions

- Anything out of scope that appears in the diff becomes its own brief.
- Accepted rows go into [acceptance.md](../acceptance.md), not only into the conversation.
- Criterion wording follows the three tables in [code-standards.md](../code-standards.md).
