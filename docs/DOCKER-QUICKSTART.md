# Docker deployment - Coxy Midnight Toolkit v2.2.3

The Docker edition is an interactive Linux **CLI**, not a browser server or YAD
GUI. It preserves student work and encrypted wallet data in SEPARATE Docker
named volumes. It does NOT bundle a Midnight blockchain node or indexer; it
connects to public Preview endpoints and may optionally use a local proof server.

## Prerequisites

- Docker Engine with the Compose v2 plugin, or Docker Desktop with WSL2 integration
- Linux `amd64` host (the Compact binary is architecture-dependent); Docker Desktop
  emulation for ARM platforms has not been acceptance-tested
- Internet access for image/package/Compact downloads and Midnight Preview
- At least 8 GB RAM and 15 GB free disk recommended for learning/proofs

## Build and start

```bash
docker compose --profile cli build toolkit
# For compilation and course navigation:
docker compose --profile cli run --rm toolkit
# To start the optional proof server:
docker compose --profile proof up -d proof-server
# Return to the toolkit for wallet, DUST and Preview interactions:
docker compose --profile cli run --rm toolkit
```

The toolkit sets `COXY_TOOLKIT_CONTAINER=1` to skip nested Docker installation. Its wallet SDK reads `COXY_PROOF_SERVER_URL`, and the setup health check also probes the configured external service instead of starting Docker inside Docker.

The toolkit container automatically uses `http://proof-server:6300` when
both services are on the Compose default network. The proof server is bound to
`127.0.0.1` on the host, not all interfaces.

## Volumes and backup

- `student-work`: source, compile output, deployment records
- `student-vault`: encrypted wallet + contract private state (sensitive)
- `student-progress`: saved A-I stage checkpoint

NEVER use `docker compose down -v` without making and testing complete backups.
`docker compose down` without `-v` leaves named volumes intact.

## Security and acceptance status

The container runs as an unprivileged user, drops Linux capabilities and does
not embed wallet files in the image. However the Node base image is not yet
pinned by digest and the Compact installer is fetched at build time, so this
is a developer convenience image, not a content-addressed release. The image
build and on-chain transaction path have NOT been exercised in a Docker daemon
by the release author. Verify on your target platform before relying on it.

For normal desktop GUI use `bash start.sh --gui` on Ubuntu/WSLg outside Docker.
