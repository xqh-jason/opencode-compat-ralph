# ADR-0005 Require an explicit iteration cap

- Status: Accepted
- Scope: entry; usage text

## Background

The original plugin defaults `max` to 0, which means unlimited. An unattended loop with a budget-free default is an outage waiting for a prompt.

## Decision

The entry step rejects any loop that does not carry `max >= 1` and prints usage instead.

## Alternatives

| Option | Cost |
|---|---|
| Default to 10 | Still a silent guess; the caller never chose the cost |
| Allow unlimited with a warning | Warnings do not stop a runaway loop |

## Consequences

Every invocation states its cost ceiling. The `RALPH max=N` prefix must always carry N, including in CI, and an invalid entry is a tested path rather than an afterthought.

## Status flow

Append-only. To overturn this decision, write a new ADR and mark this page `Superseded by ADR-XXXX`; never edit the decision text in place. Allowed values are Proposed, Accepted and Superseded.

Stages: [process.md](../process.md). Acceptance rows: [acceptance.md](../acceptance.md).
