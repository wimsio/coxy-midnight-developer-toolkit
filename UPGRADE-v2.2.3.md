# v2.2.3 Distribution Upgrade

This release retains v2.2.2's verified-deployment core. The changed files are
GUI, Docker/Nix distribution, packaging, tests and documentation. No wallet
material or contract-private-state files should be moved into the toolkit.

## Upgrade source from v2.2.2 Git

1. Download the `Coxy-Midnight-v2.2.3-Distribution.patch` file into `~/Downloads`.
2. In the **toolkit Git checkout**, not `~/midnight/issuer-app`:

```bash
git apply --check ~/Downloads/Coxy-Midnight-v2.2.3-Distribution.patch
git apply ~/Downloads/Coxy-Midnight-v2.2.3-Distribution.patch
npm test
bash start.sh --gui
bash start.sh --interact
```

No `upgrade-local` step is needed for the GUI-only interaction wrapper. If you
used a ZIP rather than a Git checkout, extract the full toolkit ZIP into a
separate source directory and retain the existing `COXY_ISSUER_APP_DIR` workspace.

## Development routes

- `bash start.sh --menu` — text Command Center
- `bash start.sh --gui` — original GTK/YAD desktop
- `bash start.sh --interact` — standalone deployed-contract interaction desktop
- `docker compose --profile cli build toolkit && docker compose --profile cli run --rm toolkit`
- `nix develop` — run only after generating and reviewing the Nix lockfile

Both detailed documents: `docs/SPECIFICATION-v2.2.2.md`, `docs/USER-MANUAL-v2.2.2.md`.
Publication to GitHub/npm requires an authenticated official repository owner
and npm Trusted Publisher setup; it has not been performed by this package.
