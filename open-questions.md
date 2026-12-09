# Open questions

Decisions that need a human, such as a technical choice or a parameter value, land here first. Unverified host behaviour is not a question any more: it is a probe, tracked in [docs/requirements.md](./docs/requirements.md) section 8.

| Question | Why it matters | Owner | Status |
|---|---|---|---|
| Which OpenCode versions must this support: 2.4.x only, or a declared range with best-effort behaviour elsewhere? | The upgrade procedure and the probe diff cost depend on the answer. | Maintainer | Decided |
| Should the user-supplied verify command ship in M1 or wait for M2? It is the only process spawn and the largest trust surface. | Shipping it early widens the attack surface before the evaluator exists. | Maintainer | Decided |
| Should a second model provider be part of the M2 evaluation set, or is one provider enough? | A single provider cannot separate loop bugs from model-specific behaviour. | Maintainer | Decided |

Row shape (placeholder example, not a real entry; append real questions in this shape, status is only Open or Decided):

```
| <question: one sentence, with options> | <why it blocks acceptance or scheduling> | <role or person> | Open |
```

| Is `durable.seq` monotonic across a host restart? The loop treats a repeated seq with a newer event time as new, but that mitigation is untested against a real restart. | If the counter resets, the loop must not freeze; the current fallback rests on `created`, not on a measurement. | Maintainer | Open |

Decided on 2026-12-09:

- The verify command ships in M1 (R3, section 5, acceptance M1-01).
- Support is the OpenCode 2.4.x family only (R11); any other version fails loudly at startup instead of running untested.
- The M2 evaluation set runs on two providers (acceptance M2-02) so a loop bug can be told apart from one model's behaviour.

Entry point: [AGENTS.md](./AGENTS.md).
