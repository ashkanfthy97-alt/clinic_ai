# ClinicAI staging handoff — 2026-10-08

This note captures the temporary staging deployment so it can be recreated
after the hourly VPS is removed. It contains no passwords, API keys, private
key material, database credentials, or session secrets.

## Current deployment

- Provider target used: `root@194.77.220.176`, Ubuntu 24.04.5 LTS.
- Public site: `https://clinic.ashkan9011.sbs` (DNS A record pointed to the VPS;
  no AAAA record was present at inspection). DNS and certificate must be checked
  again if the VPS is deleted/recreated.
- Verified SSH server ED25519 fingerprint from provider console and independent
  key scan: `SHA256:2MBuOFk03dKUoVB3s7bQUVt7yUdk3gLcz/wVKipXp7A`.
- SSH was used with `StrictHostKeyChecking=yes` and a dedicated temporary
  known-hosts file. Windows OpenSSH needed `KexAlgorithms=curve25519-sha256`
  and `HostKeyAlgorithms=ssh-ed25519` for this host. The actual local private
  key path used was `C:\Users\Yashilsystem\.ssh\clinicai_staging` (the path
  originally provided omitted a backslash). Never copy the private key to the
  VPS or repository. A recreated VPS has a new host identity: verify its new
  fingerprint from the provider console before connecting.
- VPS size observed: 1 vCPU, about 1.9 GiB RAM, 2 GiB swap, 29 GiB disk.
- Installed and verified: Node.js 24.21.0 / npm 11.19.0, PostgreSQL 16.15,
  Caddy 2.11.7. PostgreSQL listens on `127.0.0.1:5432`.
- App path: `/home/clinicadmin/apps/clinicai`; service user `clinicadmin`.
  The app runs as a systemd service named `clinicai` and listens only on
  `127.0.0.1:3000`. Caddy proxies the domain and automatically manages its
  HTTPS certificate.
- UFW is enabled for IPv4 and IPv6 with inbound SSH, HTTP, and HTTPS only
  (22/tcp, 80/tcp, 443/tcp). App and database ports are not public.
- Database: `clinicai_staging`, application role `clinicai_app` (not a
  superuser). All migrations currently in the deployed local tree ran. The
  database contains the active Meshgin Clinic row, but no staff or clinic
  membership accounts were present when checked. No doctor ID/password exists
  yet. No destructive seed or real patient data was used.
- `CLINICAI_TENANT_ENFORCEMENT_READY=false`; unfinished tenant enforcement was
  not enabled. No SMS, email, or n8n configuration was added.

## Source deployed

- Local repository: `C:\clinic-ai`, branch `codex/public-patient-booking`, HEAD
  `0af0bb6` at deployment start; branch was aligned with its origin at that
  time. Existing local changes were preserved. No commits or pushes were made.
- A source snapshot of the local working tree, including the Gemini provider
  changes and excluding `.git`, dependencies/build output, every `.env*` file,
  `.superpowers`, and `HANDOFF_REPORT_FA.md`, was copied to the VPS.
- Snapshot SHA-256:
  `C6F115C127DB4A34D8CBE843F36DEAC87C6715FA48FAD41C73B9C18C942DF9AB`.
- The checked-in and untracked local changes remain in `C:\clinic-ai`; see
  `git status --short --branch` before the next deployment. Do not reset them.

## Verification completed

- Node archive checksum was matched to the signed official Node release
  checksums; the signature was verified.
- `npm ci`, database migration, `npx tsc --noEmit`, `npm run lint`, and
  `npm run build` completed successfully on the VPS.
- Test suite completed with 167 passed, 0 failed, 10 skipped. The skipped
  tests require an isolated integration-test database and were not run against
  the staging database. Unit suite total: 177.
- Local app returned HTTP 200 for `/` and `/login`; public HTTPS `/` and
  `/login` returned 200; TLS verification succeeded; HTTP redirected to HTTPS.
- Service and PostgreSQL ports were confirmed loopback-only. UFW rules were
  checked after activation.
- `npm ci` reported 9 dependency advisories (4 moderate, 5 high) and install
  script/deprecation notices. No automatic dependency upgrades were applied.

## Gemini and account status

- Server configuration selects the Gemini provider and model
  `gemini-3.8-flash`. The API key was not installed; do not expect a live
  Gemini request to succeed until the key is entered securely on the server.
- A hidden-input SSH prompt was opened, but no confirmation that a key was
  entered or saved was received. Assume it is **not configured**. If the VPS is
  still running, check only whether the variable name exists (never print its
  value); otherwise configure it after the replacement server is ready.
- The password/ID request was investigated against the staging database.
  There were no `users` or `clinic_memberships` rows. Do not invent or reuse a
  shared default doctor password. Tomorrow, create the first owner/doctor
  account through a verified bootstrap or registration flow, with a secure
  one-time credential procedure. SMS verification is not configured, so public
  clinic-owner registration cannot complete yet.
- The app environment file is `/home/clinicadmin/apps/clinicai/.env.local`,
  owned by `clinicadmin` with mode `600`. Values must never be copied into this
  report, chat, Git, or command output.

## Recreate tomorrow

1. Confirm whether the old VPS was deleted. If recreated, obtain its new public
   IP, verify OS/resources, and independently verify the new ED25519 host
   fingerprint against the provider console. Do not reuse the old fingerprint
   or disable strict host-key checking.
2. Check DNS for `clinic.ashkan9011.sbs`; update its A record to the new IP and
   confirm whether an AAAA record should exist before enabling HTTPS.
3. Read `docs/deployment/VPS_DEPLOYMENT_RUNBOOK.md`, then use the current local
   `C:\clinic-ai` working tree. Preserve all existing branch and uncommitted
   work. Deploy a fresh source snapshot; do not pull/clone a stale Git commit in
   place of the modified local source.
4. Prepare Ubuntu 24.04, create the restricted app account and fresh PostgreSQL
   database/role, install Node 24, PostgreSQL 16, Caddy, and the systemd unit.
   Keep the DB and app bound to loopback and firewall only SSH/HTTP/HTTPS.
5. Recreate `/home/clinicadmin/apps/clinicai/.env.local` from scratch with new
   random database/session credentials and the correct HTTPS base URL. Enter
   Gemini key only through a hidden terminal prompt; never through chat, source,
   command-line arguments, or logs.
6. Run locked dependency install, migrations only (no seed/reset), build and
   checks. Use synthetic data only. Confirm `clinicai` is active, public HTTPS
   and health routes work, and the certificate is valid.
7. Provision the requested first clinic owner/doctor account through the
   reviewed secure bootstrap path; verify login and record only the safe
   account identifier, not its password.
8. Test Gemini with a synthetic, non-clinical prompt and verify the existing
   authorized availability tools and explicit write-confirmation behavior.
   Do not enable unfinished tenant security, or add SMS/email/n8n as part of
   this staging task unless separately requested.

## Safe checks if the current VPS is still running

- Service state: `systemctl is-active clinicai caddy postgresql`.
- Public listeners: `ss -ltn`; expect 22, 80, 443 publicly and 3000/5432 on
  loopback only.
- Firewall: `ufw status verbose`.
- Never display `.env.local`, database credentials, password hashes, or API key
  values while checking server state.
