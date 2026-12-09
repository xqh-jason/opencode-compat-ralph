# Subsystem index

One page per subsystem. This table only routes; the responsibility column stays at one sentence.

| Subsystem | Responsibility in one sentence | Page |
|---|---|---|
| ralph-loop | Re-feeds one task prompt inside a session until the completion promise fires, a cap is hit, or the human speaks. | [ralph-loop.md](./ralph-loop.md) |

## Adding a page

1. Copy [_template.md](./_template.md) to `<subsystem>.md`; keep the six sections in order and do not add or drop any.
2. Add a row to the table above and point the page column at the new file.
3. Unsure what a section should say? Read the shape in [_example.md](./_example.md) first.

## Conventions

- A change that touches a subsystem updates that subsystem's page in the same change.
- One fact, one place: this page does not copy rule tables or acceptance rows, it links to them.
- Link source symbols instead of pasting code; pasted code is wrong after the next change.
