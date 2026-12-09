# ADR-0007 Author host types locally instead of trusting the published package

- Status: Accepted
- Scope: types; build; upgrade procedure

## Background

The package installed beside the CLI is `@opencode-ai/plugin@1.19.6` while the CLI is `2.4.5`. Its `PluginContext` lists `agent`, `aisdk`, `catalog`, `command`, `integration`, `plugin`, `reference` and `skill`, but none of `event`, `session`, `storage` or `tool`; its SDK types still declare `session.idle`. Code that type-checks against that package can fail at runtime.

## Decision

Vendor `types/host.d.ts` with only the members the probes prove, and run `tsc --noEmit` against it in the check command. Do not import the published package for the plugin context.

## Alternatives

| Option | Cost |
|---|---|
| Depend on the published package | Compiles against the wrong generation; drift is invisible until runtime |
| No types at all | Call sites decay into stringly-typed guesses as soon as one field is renamed |

## Consequences

Every upgrade starts with the probe command and a diff of `types/host.d.ts`. When upstream publishes matching types, the vendored file can be replaced by a re-export, which is the only acceptable removal path.

Status flow: append-only. Supersede with a new ADR when upstream types catch up.
