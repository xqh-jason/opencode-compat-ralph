# ADR-0004 Keep loop state in ctx.storage

- Status: Accepted
- Scope: store; `src/host.ts`

## Background

The original plugin writes a Markdown state file under `.claude/` and parses it with `sed` and `awk`. Neither the path nor the parsing approach exists on OpenCode, and hand-parsing YAML is fragile.

## Decision

Persist one state object per session under the `ctx.storage` key `ralph:<sessionID>`.

## Alternatives

| Option | Cost |
|---|---|
| Workspace state file | Hand-written parser, path handling per project, and a file to clean up on crash |
| JSON file in the plugin directory | Needs its own locking and atomic writes; duplicates what the host already provides |

## Consequences

Atomicity and per-session isolation come from the host. State is no longer human-editable, so debugging relies on the per-step log lines. Session-delete cleanup was later measured as absent; see the update below.

## Update (2026-12-09)

P5 measured the open question: deleting a session does **not** remove its keys, and the store is project-scoped with no compare-and-set. See [p5-storage.md](../probes/p5-storage.md). The decision to use `ctx.storage` stands; cleanup is now a TTL sweep plus explicit removal on cancel (ADR-0009).

## Status flow

Append-only. To overturn this decision, write a new ADR and mark this page `Superseded by ADR-XXXX`; never edit the decision text in place. Allowed values are Proposed, Accepted and Superseded.

Stages: [process.md](../process.md). Acceptance rows: [acceptance.md](../acceptance.md).
