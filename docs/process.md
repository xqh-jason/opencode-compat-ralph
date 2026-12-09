# Stages and roles

Every change walks the same short chain: define, build, verify, review, distil. Each stage has an exit criterion that a command or a path can falsify.

## Stages

| Stage | Output | Exit criterion | Owner |
|---|---|---|---|
| Brief | `docs/task-brief/<id>.md` with scope, acceptance and a do-not-touch list | The acceptance rows can be checked by a command or a path | Author |
| Build | Code plus the subsystem page it touches | `bun test` passes locally | Author |
| Verify | Test fixtures and `docs/acceptance.md` rows | Acceptance rows have evidence paths and are marked locked | Author |
| Review | Review notes with evidence pointers | Every finding names a path or command; no adjective-only findings | Reviewer (a separate session for a solo author) |
| Distil | New or bumped `LESSONS.md` entry | The entry has why, evidence and a `seen×N` line | Reviewer |

## Role constraints

- The person who builds and the person who judges an exit criterion should not be the same. A solo author reviews in a later session at minimum.
- An exit criterion must be falsifiable by a command or a path; a stage that cannot produce one is not ready.
- Review never edits code. Findings become lessons or task briefs.

Entry point: [AGENTS.md](../AGENTS.md). Rule tables: [code-standards.md](./code-standards.md).
