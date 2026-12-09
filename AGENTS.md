# opencode-compat-ralph — entry points

This file is an index plus a few hard rules. Long-form reasoning, tutorials and design detail live in the documents it points to.

## Read first

| Task | Read first |
|---|---|
| Understand what this project is and why it rewrites rather than translates | [docs/requirements.md](./docs/requirements.md) |
| Change loop behaviour (entry, guard, judge, sender, storage) | [docs/subsystems/ralph-loop.md](./docs/subsystems/ralph-loop.md) |
| Run the checks before committing, or add a test | [docs/code-standards.md](./docs/code-standards.md), then `./scripts/check-docs.sh --dir .` |
| Start a new unit of work | [docs/task-brief/_template.md](./docs/task-brief/_template.md) |
| Record a decision that should not be re-litigated | [docs/decisions/](./docs/decisions/) |
| See what is still unverified | [open-questions.md](./open-questions.md) |
| Review someone else's change | [docs/process.md](./docs/process.md), [docs/nightly-review.md](./docs/nightly-review.md) |

## Hard rules

- [ ] Every OpenCode event and API call goes through `src/host.ts`; no other module touches `ctx.*` directly.
- [ ] A loop never starts without an explicit iteration cap (`max`).
- [ ] Completion judging reads only `content[type === "text"]`; reasoning text must never count.
- [ ] Interruption pauses on `session.execution.interrupted` first and falls back to a new user message id; text comparison is never used.
- [ ] `tsc --noEmit` passes against the vendored `types/host.d.ts`; the plugin context is never imported from `@opencode-ai/plugin`.
- [ ] `./scripts/check-docs.sh --dir .` exits 0 before any commit.
- [ ] Repository documents are English-first; `README.zh-CN.md` is a translation and must not introduce facts absent from `README.md`.
- [ ] No secrets, local absolute paths or private hostnames in committed files (enforced by gate items G2 and G3).

## Not in this file

- Tutorials and design reasoning belong in `docs/`, not here; this file only keeps pointers.
- Hard rules cap at 15; anything beyond that belongs in the three tables of [docs/code-standards.md](./docs/code-standards.md).
- Incident detail belongs in [LESSONS.md](./LESSONS.md), not in a hard rule.
