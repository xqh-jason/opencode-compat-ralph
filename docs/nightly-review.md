# Nightly review

## When to run

Suggested for the next quiet window after a batch of changes lands; the frequency is the owner's call.

This page only covers how to run the review, what to read and where results go. It contains **no trigger configuration**: scheduling belongs outside this repository.

## What to read

- Entry points and hard rules: [AGENTS.md](../AGENTS.md)
- Lessons added or bumped since the last review: [LESSONS.md](../LESSONS.md)
- Questions still waiting for a human decision: [open-questions.md](../open-questions.md)

## Prompt body

The review does not depend on any external file, so the following is the whole prompt. Paragraph order is fixed.

1. Read only: read the entry points, `LESSONS.md` and the three sources above; change no code and no document.
2. Verify facts: every finding carries an evidence pointer (a path in this repo or a runnable command). A finding without one is not a finding.
3. Report only three kinds of issue: whether the change has a single purpose, whether the affected subsystem page and rule rows were updated with it, and whether a new decision was recorded.
4. Output shape: `one-sentence finding | evidence pointer | what to add if unmet`, one per line, no adjective-only verdicts.
5. Close by proposing `LESSONS.md` entries for problems that recurred, including the `seen×N` line; do not edit files yourself.

## Where results go

By default they are returned to the owner. When a review is kept, it goes under `docs/reviews/`; that directory is excluded from the document budget.

## Conventions

- Nightly review is read-only: problems become entries, not edits.
- A conclusion without an evidence pointer is not a conclusion.
- If the same rule fires two nights in a row, handle the counter the way `seen×N` prescribes.
