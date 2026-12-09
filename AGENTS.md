# opencode-compat-ralph — entry points

This file is an index plus two working norms. Anything a command can check lives in a test or the gate, not here.

## Read first

| Task | Read first |
|---|---|
| Understand what this project is and why it rewrites rather than translates | [docs/requirements.md](./docs/requirements.md) |
| Change loop behaviour (entry, guard, judge, sender, storage) | [docs/subsystems/ralph-loop.md](./docs/subsystems/ralph-loop.md) |
| Run the checks before committing, or add a test | [docs/code-standards.md](./docs/code-standards.md), then `./scripts/check-docs.sh --dir .` |
| Start a new unit of work | [docs/task-brief/_template.md](./docs/task-brief/_template.md) |
| Record a decision that should not be re-litigated | [docs/decisions/](./docs/decisions/) |
| See what is still unverified | [open-questions.md](./open-questions.md) |
| Review someone else's change | [docs/process.md](./docs/process.md), [docs/nightly-review.md](./docs/nightly-review.md), [docs/reviews/](./docs/reviews/) |
| Check what is proven and what is still open | [docs/acceptance.md](./docs/acceptance.md) |

## Working norms

- [ ] One change, one purpose; an unrelated edit becomes another task brief.
- [ ] A host fact enters `docs/probes/` with its artifact; summaries point at it instead of restating it.

Everything else that used to be a rule is now checkable: read `test/spec-contract.test.ts`, `test/docs-contract.test.ts`, `test/fixtures.test.ts` and `./scripts/check-docs.sh` before assuming a sentence is the only guard.

## Not in this file

- Tutorials and design reasoning belong in `docs/`; this file keeps pointers.
- Incident detail belongs in [LESSONS.md](./LESSONS.md).
