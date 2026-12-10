# LESSONS

One entry per incident, written as rule / why / evidence. When the same rule is hit again, bump its counter. The gate enforces the entry markers (`### Why`, `### Evidence`, a standalone `seen×N`); the writing rules below are the part no command can check.

- `seen×N`: N is how many times the same rule has been hit. At N=3, propose promoting it into [docs/code-standards.md](./docs/code-standards.md) and give the exact row to add and the row to remove.
- The evidence field holds a path or a command, never a hash or a date filled in on someone's behalf.
- Past 40 rules, merge before adding. A merge proposal names the two entries being combined and the resulting entry.
- Entry point: [AGENTS.md](./AGENTS.md).

## Keep helper modules out of the top level of the plugins directory
### Why
Every top-level `*.ts` file in a plugins directory is loaded as a plugin; a helper there without a default export fails to load on every start. Subdirectories are not scanned.
### Evidence
`docs/probes/p2-loading.md` and `docs/probes/p6-app-context.md`
seen×1

## Call storage.scan with an object, never a bare string
### Why
The string form returns an empty list without an error, so a cleanup sweep silently believes there is nothing to clean.
### Evidence
`docs/probes/p5-storage.md`
seen×1

## Never treat every execution event as success
### Why
`failed` and `interrupted` are terminal or pause signals; continuing on them sends another iteration after a failure or an interrupt.
### Evidence
`docs/probes/p1-events.md` and `docs/subsystems/ralph-loop.md`
seen×1
## Read every state field you write
### Why
A field that is assigned but never read is a missing guard that looks implemented; `active`, `lastJudgedId` and `lastSent` were written while the loop still sent after terminal states and after a replayed message.
### Evidence
`src/lib/engine.ts` and `test/loop.test.ts`
seen×1

## Make every assertion able to fail before you trust it
### Why
A check whose expected failure cannot be produced is a decoration: fixtures with literal backslashes and a clean-room pass keyed on a phrase the model was told to print both stayed green while proving nothing.
### Evidence
`test/fixtures/m1/`, `scripts/clean-room.sh`, `test/loop.test.ts` and `test/host.test.ts`; see the 2026-12-10 nightly audit in `docs/reviews/`
seen×4

## Consume a rejected entry before sending its usage reply
### Why
A synthetic usage reply never enters the context user list, so an unconsumed invalid `RALPH` message re-enters on every reply and cancel has no state to remove.
### Evidence
`src/lib/engine.ts` and `test/loop.test.ts`
seen×1

## Parse an entry before killing a verify or removing a lease
### Why
A malformed re-entry otherwise aborts an in-flight verify and unseats the lease while the old run stays active.
### Evidence
`src/lib/engine.ts` and `test/loop.test.ts`
seen×1
