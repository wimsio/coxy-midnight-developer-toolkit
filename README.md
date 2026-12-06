# Coxy Midnight Developer Toolkit

<img  alt="image" src="https://github.com/user-attachments/assets/1ff151a1-3014-4d3a-b112-cc33acc6b085" />

**Current release:** v2.2.3  
**Blockchain:** Midnight Preview  
**Primary technologies:** Bash, JavaScript, Midnight.js, Compact, YAD, Docker and Nix  
**Project:** Coxy Midnight Developer Toolkit

### Build, Compile, Deploy and Interact with Midnight Smart Contracts — Made Simple

**Coxy Midnight Developer Toolkit** is an open-source, developer-friendly environment designed to simplify learning, building, testing and deploying privacy-capable smart contracts on the Midnight blockchain.

The toolkit brings together the Midnight Compact compiler, Midnight.js SDK, encrypted wallet management, DUST transaction funding, on-chain deployment and contract interaction into a guided development experience.

It supports both a **Bash command-line interface (CLI)** and a **graphical desktop interface powered by YAD**, making Midnight development accessible to beginners while retaining the capabilities experienced developers need.

## 🎯 Project Objectives

- **Simplify Midnight development:** Reduce the complexity of configuring and using the Midnight development toolchain.
- **Support new developers:** Provide guided lessons, reusable smart contract templates and understandable errors.
- **Automate repetitive tasks:** Assist with prerequisite checks, environment setup, compilation and artifact management.
- **Enable real blockchain development:** Support wallet funding, DUST registration, contract deployment and on-chain verification on Midnight Preview.
- **Improve developer productivity:** Offer numbered command menus, graphical controls, persistent sessions and resume functionality.
- **Support different environments:** Provide workflows for Ubuntu Linux, Windows WSL2, Docker and Nix users.
- **Promote secure development:** Preserve encrypted wallet storage, require explicit transaction approvals and prevent accidental duplicate submissions.

## 🚀 Key Features

**1. Guided Smart Contract Development**

A structured nine-stage workflow takes developers from installation and template selection to compilation, wallet setup, deployment and verification.

**2. Beginner-Friendly Smart Contract Templates**

Includes educational examples for Hello World, Counter, Voting, Escrow and Auction contracts.

**3. Bash CLI and Desktop GUI**

Developers can choose between terminal commands, a numbered Command Center or the YAD graphical desktop interface.

**4. Compact Compiler Integration**

Compile `.compact` smart contracts and inspect generated JavaScript modules, metadata, proving keys and verification artifacts.

**5. Midnight Wallet and DUST Integration**

Create or reuse encrypted wallets, synchronize with Midnight Preview, view tNIGHT balances, register NIGHT for DUST generation and verify transaction-fee readiness.

**6. Verified Smart Contract Deployment**

Deploy compiled contracts to Midnight Preview with explicit authorization, blockchain confirmation checks and durable transaction safeguards.

**7. Post-Deployment Contract Interaction**

Inspect deployed public contract state, execute supported contract circuits and verify resulting on-chain changes. The current automated state-changing example supports Hello World's `storeMessage` circuit.

**8. Developer Environment Support**

Includes installation guidance and development configurations for Ubuntu, Windows WSL2, Docker and Nix. Some host-level prerequisites and environment-specific configuration remain necessary.

**9. Professional Documentation**

Provides a technical specification, beginner user manual, architecture diagrams, installation instructions, testing guidance and glossary of blockchain terminology.

## 👨‍💻 Who Is This For?

Coxy Midnight Developer Toolkit is designed for:

- Students learning blockchain and smart contract development.
- Developers exploring Midnight and Compact.
- Educators teaching blockchain programming.
- Researchers experimenting with privacy-preserving decentralized applications.
- Open-source contributors building Midnight tooling and infrastructure.
- Experienced developers seeking a simplified local workflow.

## ⚡ Quick Start

Open the numbered Command Center:

```bash
bash start.sh --menu
```

Launch the graphical desktop interface:

```bash
bash start.sh --gui
```

Open the post-deployment contract interaction interface:

```bash
bash start.sh --interact
```

Resume a previous learning session:

```bash
bash start.sh --resume
```

These commands require the toolkit and relevant prerequisites to be installed.

## 🔐 Security and Scope

The toolkit uses encrypted local wallet storage, explicit transaction approvals, deployment guards and independent blockchain verification.

Development and blockchain acceptance testing target **Midnight Preview**, not production mainnet. The educational smart contract templates are not audited financial applications and must not be trusted with real funds.

## 🌍 Our Vision

**Making Midnight blockchain development accessible to everyone.**

Coxy Midnight Developer Toolkit aims to remove unnecessary technical barriers, encourage blockchain research and innovation, and empower developers across Africa, Asia and the rest of the world to learn and build decentralized applications.

By combining beginner-friendly tools, open-source technologies and practical blockchain development workflows, the project provides a foundation for future privacy-aware Web3 applications.

**Build. Learn. Experiment. Verify. Keep Building.**

**Coxygen Global Pty Ltd**

**https://coxygen.co/universities**

**https://discord.gg/Px7TxkF4hJ**
