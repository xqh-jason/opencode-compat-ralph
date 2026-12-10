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

| Is `durable.seq` monotonic across a host restart? P7 measured it continues (28 → 30) across two server processes; a reset is still unobserved. | The created-time fallback remains a belt for a future reset, but no reset has been seen. | Maintainer | Decided |

| Who runs `npm publish` and the navigation-repo push for M3, and in what order? | Both are irreversible public actions; the nightly left them untouched by design. | Maintainer | Decided |

Decided on 2026-12-10:

- Both GitHub repositories were made public and the navigation README was pushed as `27c0b91`; npm publication was intentionally skipped, so the navigation page points at the source-install path.

Decided on 2026-12-09:

- The verify command ships in M1 (R3, section 5, acceptance M1-01).
- Support is the OpenCode 2.4.x family only (R11); any other version fails loudly at startup instead of running untested.
- The M2 evaluation set runs on two providers (acceptance M2-02) so a loop bug can be told apart from one model's behaviour.

Entry point: [AGENTS.md](./AGENTS.md).
