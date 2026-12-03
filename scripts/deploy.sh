#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-docker}"

echo "[deploy] Running typecheck, zero-warning lint, unit tests, and production build..."
npm run typecheck
npm run lint -- --max-warnings=0
npm test
npm run build

case "$MODE" in
  docker)
    echo "[deploy] Building production image from Dockerfile.production..."
    docker build -f Dockerfile.production -t karm-os:production .
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
    ;;
  tunnel)
    if [[ -z "${TUNNEL_TOKEN:-}" ]]; then
      echo "[deploy] TUNNEL_TOKEN must be exported when using tunnel mode." >&2
      exit 1
    fi
    echo "[deploy] Building and starting stack with Cloudflare Tunnel..."
    docker build -f Dockerfile.production -t karm-os:production .
    docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile tunnel up -d
    ;;
  local)
    echo "[deploy] Starting hardened Node server locally on port ${PORT:-3000}..."
    NODE_ENV=production npx tsx server.ts
    ;;
  *)
    echo "Usage: scripts/deploy.sh [docker|tunnel|local]" >&2
    exit 1
    ;;
esac
