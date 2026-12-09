# ADR-0002 Judge completion from text content only

- Status: Accepted
- Scope: judge; `src/host.ts` helpers

## Background

Assistant messages carry `content[]` where `reasoning` and `text` entries are interleaved. The first spike matched the promise anywhere in the message and stopped early, because the model's reasoning mentioned the marker.

## Decision

Read only `content[type === "text"]` entries, and accept the promise only when it occupies one of the last three lines of that text.

## Alternatives

| Option | Cost |
|---|---|
| Regex the whole message | Reasoning text pollutes the verdict; measured false completion in the spike |
| Accept only the exact last line | Rejects trailing whitespace and a final punctuation line; brittleness for no gain |

## Consequences

A promise mentioned in passing no longer ends a run. A model that wants to stop must emit the marker as its own closing line, and an optional verify command gives a second, machine-checked judge.

## Update (2026-12-09)

Requirements v0.3 R2 refines "one of the last three lines" to "the entire content of one of the last three non-empty lines". The decision to ignore reasoning text is unchanged.

## Status flow

Append-only. To overturn this decision, write a new ADR and mark this page `Superseded by ADR-XXXX`; never edit the decision text in place. Allowed values are Proposed, Accepted and Superseded.

Stages: [process.md](../process.md). Acceptance rows: [acceptance.md](../acceptance.md).
