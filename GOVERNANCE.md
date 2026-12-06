# Governance — Coxy Midnight Developer Toolkit

**Project steward:** Coxygen Global Pty Ltd  
**Status:** Proposed operating rules until adopted by named maintainers.  
**Scope:** Toolkit source, Compact classroom templates, Bash CLI, YAD GUI, Midnight.js integration, local wallet operations, Preview deployment and contract interactions, Docker/Nix and documentation.

## 1. Purpose and roles

The project exists to make Midnight Compact smart-contract development easier to learn, test and maintain, while respecting wallet and transaction safety. It does not establish governance over separate products or repositories.

Contributors propose changes and supply evidence. Reviewers assess correctness, compatibility, security and clarity. Maintainers decide what merges; designated release owners publish verified artifacts. One person may hold multiple roles, but should not independently approve their own security-sensitive change. Responsibilities and unassigned contacts are in [MAINTAINERS.md](MAINTAINERS.md).

## 2. Everyday engineering decisions

1. Open a focused issue or pull request describing the problem, intended behavior and test evidence.
2. Prefer the smallest coherent change; do not combine an unrelated refactor with a wallet or blockchain bug fix.
3. Discuss changes to public CLI flags, `--menu` numbering, saved checkpoints, compiled artifact formats, wallet-vault compatibility, SDK APIs, supported OS images or dependency graphs **before** implementation.
4. Record decisions in the issue and update the relevant specification or manual when user-facing behavior changes.
5. Review source, generated artifacts, tests, documentation and release notes together.

A documentation-only correction usually needs a factual check and ordinary review. A wallet-signing, recovery, DUST, deployment, verification, dependency or CI publishing change needs at least **one independent qualified approval** before merge.

## 3. Student safety and educational scope

- Compiler tests, local simulations and Preview deployments are distinct acceptance levels. Do not claim real deployment based on a green offline test.
- Real on-chain writes require explicit per-action numeric approval and independent result verification.
- Preserve durable `.pending` guards and transaction journals until the outcome is reconciled; never force deletion to make a demo succeed.
- The bundled Escrow, Auction and Vote templates are classroom examples, **not audited financial or identity enforcement applications**.
- User-controlled wallet secrets stay local and out of Git, npm packages, tickets and CI artifacts.

## 4. Disagreements and conflicts of interest

Discuss competing approaches using reproducible evidence, support costs and security tradeoffs. An uninvolved maintainer resolves deadlocks and records the reasoning. Reviewers with a personal or commercial conflict must disclose it and recuse themselves where appropriate. If no independent reviewer is available for a sensitive change, keep it pending.

## 5. Release and emergency-change process

The release owner must record:

1. Exact Git commit and immutable version tag; never silently replace a published tag.
2. Tests run and not run, including Preview, Ubuntu/WSLg, Docker and Nix acceptance.
3. Source/npm archive hashes, dependency versions and relevant installer provenance.
4. Compatibility with wallet vaults, installed issuer modules, compiled Compact artifacts, on-chain records and state journals.
5. Roll-forward/rollback instructions and confirmation status of any submitted transactions.

Follow [Publishing v2.2.3](docs/PUBLISHING-v2.2.3.md) and the checked-in GitHub Actions workflows. This policy does **not** imply GitHub or npm publication has occurred.

For an urgent security fix, narrow scope and discussion time if necessary; do not bypass the independent review or relevant checks without recording the exceptional limitation. Rolling back local code does not reverse on-chain effects.

## 6. Versioning and compatibility

The existing toolkit version series is documented in [CHANGELOG.md](CHANGELOG.md). Once the maintainers adopt Semantic Versioning, define which CLI flags, APIs, formats and behavior are public compatibility contracts. Preserve existing users' saved sessions and deployed contract identifiers across compatible upgrades where practical; otherwise provide clear migration instructions and backups.

## 7. Adoption tasks

- [ ] Confirm the organization's official repository owner and maintainers.
- [ ] Confirm review requirements and branch protection in GitHub.
- [ ] Agree on supported releases, response routes and release authority.
- [ ] Record adoption date, next review date and accountable release coordinator.

Changes to this document follow the same reviewed pull-request process.
