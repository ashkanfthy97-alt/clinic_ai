# شبکه سلامت

This is an independent Persian RTL multi-clinic application. It lives in `apps/multi-clinic` beside the existing Clinic AI project; the existing app is a reference, not this product. Run commands from this directory.

## What is implemented

The app includes public clinic pages, clinic applications, platform-admin review, owner invitation and activation, password login, revocable database sessions, role-based workspaces, owner-managed doctor/receptionist invitations, tenant-scoped access checks, audit records, and database-backed authentication limits. Clinic applications remain private until approved, and an approved clinic becomes active after its owner accepts the invitation.

There is no appointment booking, patient record, clinical data, email/SMS delivery, or AI service. Staff password recovery uses a disabled server email adapter; the public response is the same for existing and absent accounts. Reset completion has a fixed aggregate limit of 30 requests per 15 minutes and, when a trusted proxy supplies the client IP, a 10-request IP limit. Invalid capabilities never trigger password hashing or create token-derived rate-limit buckets. Platform administrator MFA is mandatory before sensitive operations. Invitation tokens are returned once to the authorized API caller; deliver them through an approved private channel and never place them in logs or public pages. `/api/health` is a web-process liveness check; it does not confirm database readiness.

## Local development

Use Node 22 and npm. Install the app's independently locked dependencies:

```sh
npm ci
```

Set `DATABASE_URL`, `SESSION_SECRET`, `AUTH_RATE_LIMIT_SECRET`, `MFA_ENCRYPTION_KEY`, `MEDIA_STORAGE_PATH`, and `APP_ORIGIN` in `.env.local`. Use a local PostgreSQL database. Keep each secret private and use independent random keys of at least 32 characters. `APP_ORIGIN` must be the exact origin, including scheme, used by the browser, such as `http://localhost:3100`.

Use an independent 32-byte hexadecimal encryption key (64 hex characters) for `MFA_ENCRYPTION_KEY`. Set `MEDIA_STORAGE_PATH` to an absolute, private, writable directory outside `public/`. Docker defaults to `/app/media` on a persistent named volume; custom container paths need matching ownership for the `node` user.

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
   Set `MFA_ENCRYPTION_KEY` to an independent 64-character hex key. The default media volume path is `/app/media`; include this volume in backups.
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

## Onboarding and publication

A public application records public/legal names, contact details and explicit consent version. It creates only a pending application. Save the one-time displayed private edit capability; it grants status access and allows rejected/request-changes applications to be corrected using the same application identity and email. It is not stored in the browser and there is no email-based recovery for a lost capability in this milestone.

After password login, a new platform administrator enters a restricted enrollment state. Add the displayed key to a TOTP authenticator (SHA-1, six digits, 30-second period), confirm its code, and store the eight displayed recovery codes privately. Each recovery code is consumed once; a used TOTP period cannot be reused. Subsequent administrator logins require TOTP or a recovery code. Enrollment/review secrets never belong in logs.

Reviewing an application can approve, reject with a reason, or request changes. Approval creates a pending-setup clinic and a seven-day owner invitation; the administrator can revoke that invitation. The invited email and role cannot be changed by the recipient. Owner acceptance activates clinic membership, while the public profile remains a draft.

The owner manages profile fields, the main branch and images from the clinic workspace. Save a draft or submit it for review. Existing active clinics also migrate to draft and need an explicit publication review. Editing a published profile withdraws it until it is reviewed again. Only the administrator may publish profiles or record genuinely verified attributes. Ordinary statements in languages/amenities are labeled as clinic claims.

Images are decoded and re-encoded server-side, with EXIF removed, a 5 MiB file limit, 20-file/50 MiB clinic quota and 30 mutations per clinic per 15 minutes. Replacement is transactional and returns to pending review. Private previews require the owner or an MFA-verified administrator. Public image reads require approval, matching clinic ID, active clinic status and published profile status on every request; there is no public storage-key route. Persistent storage uses opaque names, is independent of the site's domain, and cleans incomplete/orphan uploads older than one hour on subsequent storage activity.

## Clinic operations and availability

Owners and managers manage branches, practitioner profiles, service catalogs and schedules in the clinic workspace. Only owners invite managers/doctors/receptionists, revoke invitations and disable staff memberships. Receptionists can read operational schedules and catalogs. Doctors see only their own linked practitioner, assigned locations/services and schedules, and can edit their own hours and record their own leave/blocks. These operations never expose clinical records. Every service rechecks the branded scope, live session, enabled account, active membership, exact role and active clinic; mutation transactions lock membership authority. Revoking a doctor also disables their linked practitioner, and existing sessions cannot regain that clinic's rights.

The onboarding branch is reused by its existing ID/marker. Changing public branch details atomically withdraws only that branch and marks it for review; unchanged branches and the clinic profile retain their existing publication state. New branches start private and require explicit review. The MFA-protected platform review screen shows branch details and approves that exact branch revision before republishing it; stale review pages fail. Omitted building names are preserved, and the branch form supports editing them. Public slot discovery additionally requires a published active clinic profile/branch, active verified practitioner, published service, matching branch/practitioner/service assignments and, for linked practitioners, an active enabled doctor membership. Owners cannot grant credential verification. Each practitioner save atomically clears verification and advances its identity revision; the MFA-protected approval checks the exact identity/revision fingerprint under a row lock. No uploaded credential document or public credential-number field is introduced.

Weekly schedules use weekday 0=Sunday through 6=Saturday. Clock rules use the selected branch's IANA timezone (default `Asia/Tehran`). Programmatic schedule minutes count from local midnight: starts are 0–1439; overnight ends explicitly extend past 1440, with at most 24 hours per rule. The screen interprets an equal/earlier end clock as the following day. Breaks use the same local-day coordinate. Branch hours and practitioner hours must intersect; UTC half-open breaks, closures and leave are subtracted before stepping by service duration plus buffer. The buffer must also fit in the remaining available interval. Minimum notice and maximum advance (1–90 days) use real UTC elapsed time; requests are limited to 90 days. Capacity is one. Overlapping repeated schedules are merged so duplicate slots are not produced.

`generateBookableSlots({ branchId, practitionerId, serviceId, from, through })` accepts UTC Date instants and returns UTC Date start/end pairs. A live optional clinic scope permits internal previews while retaining practitioner/service readiness gates. Local exception inputs and preview dates are converted server-side using the branch timezone; the preview shows branch-local times. Nonexistent/ambiguous IANA wall times and slots/buffers crossing a DST transition are rejected conservatively. This is availability discovery only: Task 4 must transactionally recheck generated slots, existing holds/bookings and all operational/publication gates before any hold or booking. No messages, payments or booking claims are made by Task 3.

## Automated checks

`npm test` runs the app suite, including disposable PostgreSQL/PGlite integration databases with all checked-in migrations. Integration tests refuse external `DATABASE_URL`/`TEST_DATABASE_URL` values and never target the development database. `npx drizzle-kit check`, `npm run lint`, and `npm run build` validate migration metadata, source and the production build. Container/runtime deployment and browser image-cropping interactions still need target-environment checks.
