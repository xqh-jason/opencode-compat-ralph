# ADR-0011 Consume a rejected prefix entry

- Status: Accepted
- Scope: engine, state, guard

## Background

An entry is discovered on `session.execution.succeeded` when no active state exists. The last user message is checked for a `RALPH` prefix, then passed to the parser. A parse error sends a usage reply and starts nothing. The reply goes through `session.synthetic`, which P6 measured as invisible in the context user list, so the offending message remains the last user message. Its own turn emits another `execution.succeeded`, which discovers the same entry again. Each reply therefore causes another reply. `/ralph-cancel` cannot stop the cycle because no state was ever written.

## Decision

Write the consumed marker for the offending user id before calling `start`, so a rejected prefix is handled once. Keep the write for accepted entries as well; the marker is keyed by the user message id and swept by TTL. Parse an entry before killing a verify or removing a lease, so a rejected `/ralph` leaves an already running loop untouched.

## Alternatives

| Option | Cost |
|---|---|
| Persist a rejected state and a sixth terminal | Contradicts R9: cancel removes state instead of persisting a terminal |
| Skip the usage reply for prefix entries | Contradicts R1: anything else gets a usage reply |
| Compare the reply text in the user list | The measured host never lists synthetic messages, so there is nothing to compare |

## Consequences

A typo such as `RALPH oops` produces exactly one usage reply. To retry, the user sends a corrected message with a new id. The consumed marker is not removed by cancel; TTL sweep is the only cleanup, which already prevents replay after cancel.

Status flow: append-only; overturn with a new ADR.
