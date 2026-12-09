# ADR-0008 Install by directory and keep shared modules outside it

- Status: Accepted
- Scope: packaging; plugin layout

## Background

P2 measured how 2.4.5 loads plugins. A project-scope plugin is any `*.ts` file under `<project>/.opencode/plugins/`; the global scope is the same directory under the configuration root. Every file there is loaded as a plugin, so a helper module without a default export logs `Plugin must export a default definition with an id and an effect or setup function`. A project config entry pointing at a `.ts` file is rejected with `configured plugin path must be a directory`.

## Decision

Ship a directory whose entry files export `default { id, setup }`. Shared modules live outside the plugins directory and are imported relatively. Local install copies the directory into the target plugins directory. The npm path, where a package name is declared in config, is deferred to a P2 follow-up at M3.

## Alternatives

| Option | Cost |
|---|---|
| Config `plugin` entry pointing at a file | Rejected by the loader in 2.4.5 |
| One giant single-file plugin | No module boundary for the host adapter; every change risks the whole loop |
| Publish to npm and declare the package name | Plausible, but unverified in 2.4.5; cannot be the only path |

## Consequences

The repository layout must keep `host` code and helpers out of the plugin directory. The install check at M3 must cover a copied directory, and a second check must be added once the npm path is measured.

## Update (2026-12-09)

P6 measured the loader: it reads `*.ts` directly in the plugins directory and does not recurse. Helpers can therefore live in `plugins/lib/` (inside the directory, one level down) or outside it; only top-level files are plugins. The entry-file rule stands.

Status flow: append-only; overturn with a new ADR.
