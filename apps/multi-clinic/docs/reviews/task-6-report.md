# Task 6 implementation report

Base: 2ed7cb951d8e6a796fa29adc1f304f588d23c3b9
Branch: codex/network-health-platform
Date: 2026-10-13
Status: implementation complete; controller's independent review pending.

## Deliverables

- Replaced stale English README with Persian local/production/VPS operating guide; all final environment keys, one-time admin bootstrap, MFA and publication gates, disabled provider limitations, migration review, media ownership, PWA privacy, monitoring, key retention/rotation constraints and rollback limits documented.
- New Node/dynamic readiness route queries SELECT 1 with generic no-store 200 ready / 503 unavailable responses; no DB credentials/error text/logging. Liveness has no-store and stays healthy through DB loss.
- Shared pool connection/acquisition timeout 2 seconds; ready query timeout 1.5 seconds. Pool limit applies to normal app requests as documented, and production load validation remains open.
- Compose forwards required clinical-record key and refuses empty value, binds web to loopback, keeps PostgreSQL unpublished, uses non-root UID1000 for runtime/operations, drops capabilities and disables privilege escalation. Readiness healthcheck uses 4.5-second HTTP abort / 5-second container timeout.
- Docker operations stage non-root; runner media directory owned by node with 0700. Fixed /app/media persistent mount avoids custom path/ownership mismatch; direct local media path remains configurable.
- Git and build context exclude local media/backups/dump/age artifacts and env secrets.
- Coordinated age backup stops web and forbids every other writer across DB/media/env copies; instructions include off-server retention, offline decryption identity, relative checksums, fresh restore project/volumes/alternate loopback port and retained release image. Restore requires the same encryption/HMAC keys; incompatible schema needs complete DB/media/key restore with explicit post-backup data-loss interval, no automatic down migrations.
- No DB schema/migration edits, VPS/domain/Cloudflare/provider changes, or GitHub push.

## Verification evidence

RED: operational-health failed because readiness route was absent. Compose CLI config test failed because CLINICAL_RECORD_ENCRYPTION_KEY was absent. GREEN: both pass after implementation.
RED: stalled real PostgreSQL TCP handshake exceeded a 4-second probe budget with no connection timeout. GREEN: same local socket returns generic 503 after configured 2-second acquisition timeout.

Final npm test: 45/45 pass, 0 fail, 0 skipped (31.5s).
Final npm run lint: exit 0.
Final npx tsc --noEmit: exit 0.
npx drizzle-kit check: exit 0, Everything's fine.
Final npm run build: exit 0; /api/health and /api/ready dynamic routes.
Docker Compose CLI static config (test with generated fake env): pass, daemon not required; required clinical key/mounts/non-root/no DB port checked.
git diff --check: exit 0; only expected Windows CRLF normalization warnings.
Local runtime Node v26.4.0, Next 16.3.6, Docker CLI 29.8.0, Compose v5.5.1. Docker image targets Node22; image runtime not verified.

Initial types/build found @types/pg QueryConfig omission of per-query query_timeout despite installed pg client.js reading it. Fixed by inferred config object with valid structural QueryConfig compatibility; no any/unsafe cast/runtime change. Final checks above rerun after correction.

Docker build attempted locally: docker build --target runner --tag network-health-task6-check .
Exit 1 before image build:
ERROR: request returned 500 Internal Server Error for API route and version http://%2F%2F.%2Fpipe%2FdockerDesktopLinuxEngine/_ping, check if the server supports the requested API version
Docker version also returned HTTP500 for dockerDesktopLinuxEngine/v1.56/version. Existing daemon limitation persists; not modified/restarted.

## Self-review and remaining limitations

Self-review corrected backup checksum portability (relative names under backup directory), explicit CHOWN/FOWNER only for scoped old-volume repair under cap_drop ALL, and wait-for-readiness startup commands. Compose CLI confirms run --cap-add and start --wait supported.
PWA/cache production code preserved, tests pass; no API/private response cache added.
No real image build/container startup/volume initialization or backup/restore run was possible with unavailable daemon. Real PostgreSQL load and concurrency, role split (runtime currently shares broad bootstrap role), TLS/proxy, provider setup and browser/PWA validation still require a separate authorized environment. Retention job not configured. No online encryption/HMAC rotation tool exists; documentation requires a separately reviewed migration instead of blindly replacing keys.

Commit: 45e88681182348329c86b04fd8b775cd23210b06 — chore(multi-clinic): prepare VPS operations. Review diff: review-task-6.diff. Post-commit git status contains only the five approved untracked specs/plan files; app working tree clean.

## Task 6 review fix: private media traversal

Review P2: the temporary root repair command under cap_drop ALL had CHOWN/FOWNER but could not traverse old private 0700 directories owned by another UID. Added --cap-add DAC_READ_SEARCH to this one-time, /app/media-scoped command and explained each added capability in Persian. Normal web/migrate capability configuration remains unchanged.

Fix base: 291101aa6267506ca5ca767772db6477d2ccfd5d.
Static verification: installed Docker Compose run --help confirms --cap-add list and --user supported. Compose config with generated fake env confirms normal web/migrate user 1000:1000, cap_drop [ALL], no cap_add; a temporary repair override resolves user 0:0, cap_drop [ALL], exactly CHOWN/FOWNER/DAC_READ_SEARCH. No container was executed; daemon limitation persists. git diff --check exit0; only README changed, 2 insertions/2 deletions. Full suite not rerun for this documentation-only fix as controller instructed.
Fix diff: review-task-6-fix.diff.
Fix commit: 09f1633390269867d4e80381dbeb76ec06cb45f1 — docs(multi-clinic): fix media ownership repair capability. Post-commit working tree clean.
