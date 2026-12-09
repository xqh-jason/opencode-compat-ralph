# ADR-0003 Detect human interruption by message id

- Status: Superseded by ADR-0006
- Scope: guard; state shape

## Background

Messages sent by `ctx.session.synthetic` never appear in the user list returned by `ctx.session.context`. Comparing the last user message text against the loop's own sends therefore misreads the loop's own output as human input.

## Decision

Store the id of the last human user message in `lastUserID` and treat any new user id as an interruption.

## Alternatives

| Option | Cost |
|---|---|
| Compare message text | Cannot distinguish synthetic sends from human input; a measured dead end |
| Watch inbox events only | Misses messages that arrive between event delivery and the next turn check |

## Consequences

The guard has a precise anchor for interruption. Pausing sets `active: false` immediately, so a missed resume is visible rather than silently spinning.

## Status flow

Append-only. To overturn this decision, write a new ADR and mark this page `Superseded by ADR-XXXX`; never edit the decision text in place. Allowed values are Proposed, Accepted and Superseded.

Stages: [process.md](../process.md). Acceptance rows: [acceptance.md](../acceptance.md).
