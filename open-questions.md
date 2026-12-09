# Open questions

Decisions that need a human, such as a technical choice or a parameter value, land here first. Unverified host behaviour is not a question any more: it is a probe, tracked in [docs/requirements.md](./docs/requirements.md) section 8.

| Question | Why it matters | Owner | Status |
|---|---|---|---|
| Which OpenCode versions must this support: 2.4.x only, or a declared range with best-effort behaviour elsewhere? | The upgrade procedure and the probe diff cost depend on the answer. | Maintainer | Open |
| Should the user-supplied verify command ship in M1 or wait for M2? It is the only process spawn and the largest trust surface. | Shipping it early widens the attack surface before the evaluator exists. | Maintainer | Decided |
| Should a second model provider be part of the M2 evaluation set, or is one provider enough? | A single provider cannot separate loop bugs from model-specific behaviour. | Maintainer | Open |

Row shape (placeholder example, not a real entry; append real questions in this shape, status is only Open or Decided):

```
| <question: one sentence, with options> | <why it blocks acceptance or scheduling> | <role or person> | Open |
```

Decided on 2026-12-09: the verify command ships in M1. It is already in the M1 acceptance row and in R3; the contract that bounds it is section 5 of the requirements.

Entry point: [AGENTS.md](./AGENTS.md).
