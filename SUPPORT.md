# Support — Coxy Midnight Developer Toolkit

**Project:** Coxy Midnight Developer Toolkit  
**Project steward:** Coxygen Global Pty Ltd  
**Current packaged release:** v2.2.3 (see [CHANGELOG.md](CHANGELOG.md))

This is an open-source learning and development toolkit for Midnight Compact smart contracts. It includes a Bash CLI, a numbered Command Center, a local YAD desktop GUI, Preview wallet/DUST tools, deployed-contract interaction, and Docker/Nix development options.

## 1. Choose the right support route

| Need | Route |
| --- | --- |
| Installation, setup, prerequisites or beginner guidance | [README.md](README.md), [Beginner tutorial](docs/FRESH-STUDENT-TUTORIAL.md) and [User Manual](docs/USER-MANUAL-v2.2.2.md) |
| Reproducible failure or enhancement | Open a GitHub issue in **this repository**, once the repository is published |
| CLI, GUI or build failures | Follow [Testing](docs/TESTING.md), then open a sanitized issue |
| Docker or Nix help | [Docker quick start](docs/DOCKER-QUICKSTART.md) or [Nix instructions](nix/README.md) |
| Suspected vulnerability | **Private** route in [SECURITY.md](SECURITY.md) |
| Community conduct concern | **Private** route in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |

> **Publication setup required:** Add the actual issue URL, discussion/support channel and triage owners when the GitHub repository is operational. Do not imply GitHub Discussions or private security reporting is enabled before checking it.

## 2. Self-service diagnostics

From the toolkit root, first use read-only or offline tools:

```bash
bash start.sh --menu           # Numbered Command Center
bash start.sh --gui            # YAD desktop, if installed
npm test                       # Offline regression suite
bash ./coxy-issuer.sh doctor --offline
bash ./coxy-issuer.sh wallet-ready   # Read-only; prompts locally if needed
```

For the exact available commands, use the toolkit's `--help`/menus and [README.md](README.md). `wallet-ready` is **not** a standalone Linux shell command.

For a compiler problem, provide the Compact and Node versions and a minimal **synthetic** `.compact` example. For an RPC problem, distinguish transport warnings from confirmed chain status. If submission or confirmation is uncertain, use read-only status/reconciliation rather than retrying a transaction.

## 3. Write a useful bug report

Provide the following **without secrets**:

1. **Version:** release or commit SHA; note if the toolkit source and installed `issuer-app` modules have different versions.
2. **Platform:** Ubuntu release, Windows WSL2/WSLg, Docker or Nix; CPU architecture and, where useful, available memory.
3. **Toolchain:** Node.js/npm, Compact, Midnight SDK, Docker/Compose, YAD or Nix versions relevant to the defect.
4. **Reproduction:** smallest synthetic source file, exact steps and command used.
5. **Expected vs actual:** clear outcome and a short, scrubbed error message.
6. **Scope:** offline simulation, Preview RPC/indexer, on-chain submission or confirmation; indicate which steps were actually verified.

A short excerpt such as `does not provide an export named isRoutineTransportNotice` is preferable to a full terminal dump.

**Never attach or paste** wallet passwords, 24-word recovery phrases, raw seeds, signing keys, encrypted vaults, private-state stores, maintenance signing material, tokens, cookies, local configuration secrets, complete debug dumps or `.env` files. Avoid actual student identifiers and unnecessary public addresses or transaction IDs; use synthetic examples.

## 4. Response and escalation

Support is **best effort** until maintainers publish specific commitments. A reported issue is not permission to ignore transaction uncertainty or bypass a security check. Add new evidence to an existing issue rather than creating duplicates.

- **Public support/discussion URL:** TODO: confirm after GitHub publication.
- **Triage owner and backup:** TODO: assign in [MAINTAINERS.md](MAINTAINERS.md).
- **Support hours and targets:** TODO: approve and publish if offered.

Contributors who can reproduce or fix an issue should follow [CONTRIBUTING.md](CONTRIBUTING.md).
