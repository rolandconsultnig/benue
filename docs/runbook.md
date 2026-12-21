# CEWERS Operations Runbook

## 1. System Overview

CEWERS uses PostgreSQL/PostGIS, a NestJS API, a React console served by Nginx, a Redis-backed USSD/SMS/Voice gateway, private RustFS S3-compatible object storage, and Caddy or an existing host Nginx for HTTPS termination.

## 2. Production Deployment

1. Copy `.env.example` to `.env` and set every required placeholder. Generate independent secrets with `openssl rand -base64 48`.
2. Point the `CEWERS_DOMAIN` DNS record at the server. The core stack publishes the console and MinIO only on loopback (`4412` and `19000` by default), ready for an existing host Nginx HTTPS virtual host. Adapt `deploy/host-nginx.conf` to the selected domain and ports; it deliberately has no port-80 listener.
3. Start the reviewed core release:

```bash
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
```

4. To use the bundled Caddy HTTPS terminator instead of an existing host proxy, enable the `caddy` profile and explicitly allocate unused HTTP/HTTPS ports. To enable telecom, first configure Africa's Talking with `AT_USERNAME`, `AT_API_KEY`, and the callback token, then enable the `telecom` profile. Register callbacks as `https://<domain>/ussd?token=<GATEWAY_CALLBACK_TOKEN>` (and the equivalent `/sms` and `/voice` URLs).

The API container runs `prisma migrate deploy` before opening its listener. It never seeds demo users or sample incidents. When telecom is enabled, the simulator is disabled and Swagger is not exposed in production.

### Updating Production

Take a database and media backup, verify the migration set in staging, then deploy:

```bash
git pull origin main
docker compose --env-file .env -f docker-compose.prod.yml up -d --build
docker compose --env-file .env -f docker-compose.prod.yml ps
curl --fail https://<domain>/api/health
```

## 3. Identity Management

Operators sign in with usernames. Administrators onboard staff through the personnel directory; the API generates a one-time temporary password. Operators must replace it at first sign-in. Password changes revoke existing refresh sessions, and deactivation revokes outstanding refresh tokens.

Do not run `prisma:seed` against production. If an initial bootstrap account is unavoidable, create it through a controlled process, deliver its temporary password privately, and confirm the password change.

## 4. Database and Media Management

### Backups

Automate daily PostgreSQL dumps and MinIO versioning/replication or object-level backup. Encrypt backups, retain an offsite copy, restrict access, and monitor failures. A manual dump can be created with:

```bash
docker exec cewers-postgres-prod pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > cewers_$(date +%F).sql
```

Do not store dumps on the same disk as the only production database.

### Restore Drill

Test restoration regularly in an isolated environment and record recovery time and data-loss objectives. Never rehearse a destructive restore on the production service.

### Migrations

Review the SQL under `packages/api/prisma/migrations`, then verify in staging with:

```bash
pnpm --filter @cewers/api prisma:deploy
```

The same reviewed migrations run automatically at API container startup.

## 5. Health and Scaling

- `/api/health` checks process and database readiness.
- `/api/health/live` checks only process liveness.
- Caddy provides HTTPS; API and gateway ports are not published directly.
- MinIO buckets remain private. Browser uploads/downloads use short-lived signed URLs.

The supplied Compose deployment is single-replica. Do not increase API replicas without adding a shared Socket.IO adapter and distributed scheduler coordination. USSD sessions use Redis and expire after five minutes; local in-memory sessions are for development only.

## 6. Incident Response

Preserve relevant API, gateway, Caddy, and database logs without recording report contents or phone numbers. Rotate credentials if exposure is suspected, deactivate affected users, and invalidate sessions. Complete a restore and access-control review before returning a compromised deployment to service.
