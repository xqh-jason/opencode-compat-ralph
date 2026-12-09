# LESSONS

One entry per incident, written as rule / why / evidence. When the same rule is hit again, bump its counter.

**Entry format** (the fenced block is a format sample, not a real entry; real entries are `##` headings appended at the end of this file)

```
## <imperative rule: one sentence, decidable>
### Why
<one-sentence principle, no project-specific detail>
### Evidence
<path inside this repo, or a runnable command>
seen×1
```

**Writing rules**

- An entry is the window from a `##` heading to the next `##` heading and must contain `### Why`, `### Evidence`, and a line that is only `seen×N`. A `##` section with none of those markers is treated as prose and reported as a warning, not counted as an entry.
- The counter is `seen×N`: N is how many times the same rule has been hit. At N=3, propose promoting the rule into [docs/code-standards.md](./docs/code-standards.md) and give the exact row to add and the row to remove.
- The evidence field holds a path or a command, never a hash or a date filled in on someone's behalf.
- Past 40 rules, merge before adding. A merge proposal names the two entries being combined and the resulting entry.
- Entry point: [AGENTS.md](./AGENTS.md).

## Put shared modules outside the plugins directory
### Why
Every `*.ts` file under a plugins directory is loaded as a plugin; a helper without a default export fails to load and produces noise on every start.
### Evidence
`docs/probes/p2-loading.md`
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
