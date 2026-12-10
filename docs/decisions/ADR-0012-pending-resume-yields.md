# ADR-0012 Pending resume yields to a human message

- Status: Accepted
- Scope: engine, guard

## Background

`state.pending` is written before a send so a crash between marking the iteration and sending it can be resumed on a later event. The resume branch originally ran before reading the context, so a new human message arriving in the same window was adopted as harmless or ignored entirely, and the loop sent another iteration. That breaks R4 and I5 in exactly the case where a human is trying to stop the loop.

## Decision

Read the context and apply `userMessageAfter` before the pending branch. A new human id pauses the run; the loop's own normalized prompt is adopted as before. Only when no human interruption is present does the pending branch send the marked iteration once.

## Alternatives

| Option | Cost |
|---|---|
| Keep pending first and check the user after sending | One unwanted send per crash window, with no way to recall it |
| Drop the pending mechanism | A marked iteration is lost after the crash, so the loop stalls without a send |
| Compare message text only | Host normalization can change the text; the message id is the stable signal |

## Consequences

The pending branch now has two tests: one with a new human message (pause, no send) and one without (one `send:resume`). The branch no longer violates the interruption invariant, and the crash recovery keeps its single-send guarantee.

Status flow: append-only; overturn with a new ADR.
