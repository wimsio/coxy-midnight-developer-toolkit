# Coxy Midnight Developer Toolkit v2.2.3 - Linux x86_64 CLI container.
# IMPORTANT: this image is not content-addressed. Before production publishing,
# pin the approved Node image digest AND the reviewed Compact installer SHA256.
# Never COPY an issuer wallet, private state or environment secrets into the image.
FROM node:24-bookworm-slim
ARG COMPACT_VERSION=0.37.0
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates bash curl git unzip xz-utils tar python3 build-essential \
      && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 1000 --shell /bin/bash student
USER student
ENV HOME=/home/student \
    PATH=/home/student/.local/bin:/home/student/.compact/bin:$PATH \
    COXY_ISSUER_APP_DIR=/home/student/midnight/issuer-app \
    COXY_ISSUER_VAULT_DIR=/home/student/.local/share/coxy-midnight-issuer/preview \
    COXY_PROOF_SERVER_URL=http://proof-server:6300 \
    COXY_TOOLKIT_CONTAINER=1
RUN set -eu; mkdir -p "$HOME/.local/bin" "$HOME/midnight"; \
    curl --proto '=https' --tlsv1.2 -fLsS --retry 2 \
      'https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh' \
      -o /tmp/compact-installer.sh; \
    sh /tmp/compact-installer.sh; \
    rm -f /tmp/compact-installer.sh; \
    compact update "$COMPACT_VERSION"; \
    compact compile --version
WORKDIR /opt/coxy
COPY --chown=student:student . /opt/coxy/
ENTRYPOINT ["bash"]
CMD ["./start.sh", "--menu"]
