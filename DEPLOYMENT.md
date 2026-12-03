# Production Deployment & Remote Access Guide

## Architecture Overview
RTA by KARM runs as a unified Express + Vite/static frontend server (`server.ts`) bound to `0.0.0.0:3000`, backed by the KARM Gateway (`127.0.0.1:8787`), Flux Intelligence Engine (`127.0.0.1:8788`), and PostgreSQL (`src/db`).

- Health endpoints:
  - `GET /healthz` — fast application liveness probe with uptime.
  - `GET /api/health` — app health JSON.
  - `GET /readyz` — full upstream gateway + database readiness check.

## Environment Variables
Copy `.env.example` to `.env` (never commit `.env` or secret values). Key remote-access and production settings:
- `NODE_ENV=production`
- `APP_PUBLIC_URL=https://rta-karm.yourdomain.com`
- `ALLOWED_ORIGINS=https://rta-karm.yourdomain.com`
- `PORT=3000` (optional `PORT_AUTO_INCREMENT=true` for local multi-instance setups)
- `SETUP_CODE` & `SESSION_SECRET` (must be replaced from example values in production)
- `TUNNEL_TOKEN` (required only when running the Cloudflare Tunnel sidecar)

## Option 1: Docker Compose + Cloudflare Tunnel (Recommended Zero-Port Remote Access)
1. Provision a Cloudflare Tunnel and copy its token into `.env` as `TUNNEL_TOKEN`.
2. Deploy cleanly in one command:
   ```bash
   ./scripts/deploy.sh tunnel
   ```
   This runs typecheck, zero-warning lint, unit tests, builds `Dockerfile.production` as a non-root container, and launches PostgreSQL + App + `cloudflared` with automatic HTTPS termination.

## Option 2: Direct Production Container / Cloud Host (Fly.io, Render, Railway)
```bash
./scripts/deploy.sh docker
```
Or build `Dockerfile.production` directly in your PaaS and configure health checks against `/healthz` on port `3000`.

## Security & Graceful Shutdown
- Security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, conditional `Strict-Transport-Security`), explicit origin allowlist CORS, and `X-Request-Id` correlation are active on all routes.
- `SIGTERM` / `SIGINT` handlers drain HTTP connections, close Vite/gateway sockets, and close the PostgreSQL pool cleanly before exit.
