# <subsystem> (worked example)

This is a worked example with no real project content. Rename it to `<subsystem>.md` when you need it, or delete it.

## Responsibilities and boundaries

Example: this page owns "accept input and store it as one pending record"; it does not own notifications, counters or reconciliation.

## Source of truth

Example: a single struct definition file is the sole source of field meanings; other documents point at it instead of restating fields.

## Runtime path

1. Example: the entry point receives one request.
2. Example: after validation, one record is written.
3. Example: the record identifier is returned to the caller.

## State transitions

Example: a record moves from "not started" to either "in progress" or "cancelled", and only this page's owner changes the state.

## Constraints and failures

Example: validation must never be skipped; a failed write must return a locatable error id and let the caller decide whether to retry.

## Verification

`<your-test-cmd>`

Template: [_template.md](./_template.md). Index: [README.md](./README.md).
