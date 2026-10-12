# شبکه سلامت

This is an independent Persian RTL multi-clinic application. It lives in `apps/multi-clinic` beside the existing Clinic AI project; the existing app is a reference, not this product. Run commands from this directory.

## What is implemented

The app includes public clinic pages, clinic applications, platform-admin review, owner invitation and activation, password login, revocable database sessions, role-based workspaces, owner-managed doctor/receptionist invitations, tenant-scoped access checks, audit records, and database-backed authentication limits. Clinic applications remain private until approved, and an approved clinic becomes active after its owner accepts the invitation.

There is no appointment booking, patient record, clinical data, email/SMS delivery, AI service, password reset, or MFA. Invitation tokens are returned once to the authorized API caller; deliver them through an approved private channel and never place them in logs or public pages. `/api/health` is a web-process liveness check; it does not confirm database readiness.

## Local development

Use Node 22 and npm. Install the app's independently locked dependencies:

```sh
npm ci
```

Set `DATABASE_URL`, `SESSION_SECRET`, `AUTH_RATE_LIMIT_SECRET`, and `APP_ORIGIN` in `.env.local`. Use a local PostgreSQL database. Keep each secret private and use independent random keys of at least 32 characters. `APP_ORIGIN` must be the exact origin, including scheme, used by the browser, such as `http://localhost:3100`.

Apply migrations to the database named in `DATABASE_URL`, then start the development server:

```sh
npm run db:migrate
npm run dev
```

Open http://localhost:3100. `npm run lint` and `npm run build` check the app; `npm start` serves a production build.

## VPS deployment with Docker Compose

These steps prepare a deployment; they do not configure a VPS, DNS, firewall, or TLS certificate. Install Docker Engine and its Compose plugin on the VPS. Copy this directory to a separate location such as `/opt/network-health`; the root Clinic AI app is not used by this deployment.

1. Copy `.env.example` to `.env` and restrict access to the operator (for example, `chmod 600 .env`). Set a unique `POSTGRES_PASSWORD` using letters and digits only, then put the same value in the `DATABASE_URL` password portion. The database hostname in that URL must be `db`, for example `postgresql://network_health:<password>@db:5432/network_health`.
2. Set independent random values of at least 32 characters for `SESSION_SECRET` and `AUTH_RATE_LIMIT_SECRET`. Set `APP_ORIGIN` to the exact public HTTPS origin with no trailing slash, for example `https://example.com`. Keep `AUTH_TRUST_PROXY=false` unless the trusted reverse proxy overwrites `X-Forwarded-For` with the actual client address.
3. Before first serving traffic, build the migration image and apply the checked-in migrations to the database configured by `DATABASE_URL`:

   ```sh
   docker compose build migrate
   docker compose run --rm migrate
   ```

   Back up the database before applying later migrations. These commands change the database; review the target URL and backup first. Migration code is run from the build stage and receives only the database URL at runtime; secrets are not build arguments.
4. Build and start the web app with its required database, session, rate-limit, and origin settings:

   ```sh
   docker compose up -d --build web
   docker compose ps
   docker compose logs --tail=100 web
   curl --fail http://127.0.0.1:3100/api/health
   ```

   PostgreSQL has no published host port, uses a persistent named volume, and must pass its health check before the web service starts. The web port is bound to VPS loopback only. Put nginx or Caddy with TLS in front of `127.0.0.1:3100`, preserve the original `Host`, set the forwarded protocol, and overwrite `X-Forwarded-For` rather than trusting a client-provided value. Set `AUTH_TRUST_PROXY=true` only after that proxy behavior is verified. Redirect HTTP to HTTPS before public access.
5. For an empty database, create the first platform administrator once. Temporarily set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (12–128 characters), and `BOOTSTRAP_ADMIN_NAME` in `.env`, then run:

   ```sh
   docker compose run --rm migrate npm run db:bootstrap-admin
   ```

   Remove those three values from `.env` immediately afterward. The bootstrap command refuses to create a second administrator or replace an existing identity. There is no public admin signup.
6. For later application updates, keep the current image available for rollback, run reviewed migrations first when needed, then use `docker compose up -d --build web` and inspect health/logs before routing traffic.

`.env` is ignored by Git; never commit it. Docker Compose passes secrets to the running container environment, so host administrators and Docker daemon administrators can inspect them. Keep VPS and Docker access limited to trusted operators. Use reviewed immutable image digests and a tested backup/restore procedure before a production launch.

## Database operations

`npm run db:generate` generates a Drizzle migration from the schema. Review and commit the resulting migration before deployment. `npm run db:migrate` applies migrations to `DATABASE_URL`; it is not run automatically by application startup. The app currently uses one PostgreSQL role for app queries and migrations. Restrict database/network access and replace this with a least-privilege migration/runtime role split before handling sensitive clinical data.

The application performs origin checks for browser mutations in production and limits authentication attempts using database-backed windows. When `AUTH_TRUST_PROXY=true`, the app uses the forwarded client address, so only enable it behind a proxy that overwrites the header. Expired sessions, invitations, and rate-limit rows need a scheduled retention task. There is no database readiness endpoint yet; monitor PostgreSQL and the app separately.

The Docker image uses Node 22 slim and Next standalone output. Fonts are bundled locally. Container execution, reverse-proxy/TLS configuration, secret rotation, backup restoration, and VPS behavior still need verification in the target environment. This starter is not a production security certification or a clinical system approval.
