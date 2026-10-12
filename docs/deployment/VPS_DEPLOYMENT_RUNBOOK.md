# ClinicAI VPS Deployment Runbook

This runbook records the verified temporary staging deployment at commit
`187d0ee456593a63f5121d9e5655325a7d4837a3`. It provides a fast synthetic-data
staging path and a separate production checklist. A successful staging deploy
does not establish production readiness.

## Verified staging baseline

- Repository: private `ashkanfthy97-alt/clinic_ai`; branch `main`.
- Staging commit: `187d0ee456593a63f5121d9e5655325a7d4837a3`.
- VPS: Ubuntu 24.04.4 LTS, 1 vCPU, about 2 GiB RAM, 2 GiB swap, and about 30 GiB disk.
- Runtime: Node.js 24.21.0, npm 11.19.0, PostgreSQL 16.15, Caddy 2.11.7.
- App directory: `/home/clinicadmin/apps/clinicai`; app service user: `clinicadmin`.
- Database: `clinicai_staging`, role `clinicai_app`; 7 migrations and 19 tables verified.
- App listens only on `127.0.0.1:3000`; PostgreSQL listens only on loopback.
- UFW inbound allowlist: `22/tcp`, `80/tcp`, `443/tcp` for IPv4 and IPv6. No public `3000` or `5432`.
- Caddy reverse proxy and automatic Let’s Encrypt TLS were verified for
  `clinic.ashkan9011.sbs`. Treat that domain as a historical staging example;
  verify the intended DNS records before reusing it.
- `npm ci`, typecheck, lint, production build, migration, local HTTP, public
  HTTPS and `/login` checks passed. No app source was changed during deployment.
- Staging used synthetic data only. OpenAI/Azure provider credentials were not
  configured. The destructive demo seed was not run.

## A. Fast staging deployment

Use this path only for a temporary environment with synthetic data. Keep a
separate, owner-approved decision gate for every production-only control below.

### 1. VPS prerequisites

**Purpose:** Start from a supported, reachable Ubuntu 24.04 VPS with enough
resources for the verified staging footprint.

**Procedure:** Record OS, kernel, CPU, RAM/swap, disk and public addresses. Do
not run a full system upgrade automatically; inspect pending updates and apply
security updates in a planned maintenance window. Do not add a database or app
port to a provider-level firewall.

**Verify:** `cat /etc/os-release`, `uname -a`, `nproc`, `free -h`, `df -hT`,
`ip -brief address`.

**Expected:** Ubuntu 24.04, at least the verified staging footprint, SSH
reachable. **Stop if:** the OS, disk, memory, network policy, or provider
firewall differs materially; determine the cause before continuing.

### 2. Administrative SSH access

**Purpose:** Use a dedicated non-root administrator, not routine root login.

**Procedure:** Create a named admin account with sudo and install only its
public ED25519 key in `authorized_keys`. Keep the private key on the owner's
client. Verify a new key-based login and interactive sudo before relying on the
account. Keep a recovery session open until the new session is proven.

**Verify:** From a new client terminal, `ssh -i <private-key-path>
<admin-user>@<server>`; then `whoami` and `sudo whoami`.

**Expected:** The named admin logs in by key and sudo returns `root`.
**Stop if:** the new session or sudo fails. Never place private keys, passwords,
or passphrases in this repository or a command line.

### 3. Firewall baseline

**Purpose:** Allow only SSH until Caddy is ready.

**Procedure:** Inspect current UFW state, `IPV6` in `/etc/default/ufw`, listening
sockets, and nftables. On a fresh host, explicitly allow `22/tcp` before
enabling UFW; set incoming deny and outgoing allow. Do not restrict SSH to one
client IP. Verify the new SSH access path before enabling the firewall.

**Verify:** `sudo ufw status verbose`, `sudo ss -lntup`,
`sudo nft list ruleset`.

**Expected:** UFW active with incoming deny/outgoing allow and SSH allowed on
IPv4 and IPv6. **Stop if:** IPv6 handling is unclear, an unexpected public
service exists, or SSH preservation cannot be proven. Keep `80`, `443`, `3000`
and `5432` closed at this stage.

### 4. Node.js and basic build tools

**Purpose:** Match the runtime that built and ran this repository successfully.

**Procedure:** Use Node.js 24 LTS from a trusted, documented Ubuntu-compatible
source; install Git, curl, CA certificates and `build-essential` only if
missing. Do not upgrade project dependencies to solve a deployment mismatch.

**Verify:** `node --version`, `npm --version`, `git --version`.

**Expected:** Node.js 24.x and npm 11.x, Git available. **Stop if:** the
repository runtime requirement differs or the selected Node source cannot be
verified.

### 5. PostgreSQL and dedicated application database

**Purpose:** Provide a private database owned by a non-superuser app role.

**Procedure:** Install Ubuntu’s PostgreSQL package (the verified deployment
used PostgreSQL 16.15), start and enable PostgreSQL, and keep
`listen_addresses` on loopback. Create `clinicai_staging` and a dedicated
login role `clinicai_app` that is not a superuser and has no unnecessary role
creation privileges. Set its strong random password through an interactive
`psql` password prompt, not a command argument. Store the resulting connection
configuration only in a mode-`600` server-side env file. Do not reuse any
temporary credential.

**Verify:** `sudo systemctl is-active postgresql`,
`sudo systemctl is-enabled postgresql`, `sudo ss -lntp | grep 5432`, and an
interactive connection check as `clinicai_app` to `clinicai_staging` followed
by `select 1;`.

**Expected:** PostgreSQL active/enabled and bound to loopback; the app role can
connect; UFW has no `5432` rule. **Stop if:** PostgreSQL listens on a public
address, the role is privileged, or the connection check fails.

### 6. Read-only GitHub access

**Purpose:** Clone the private repository without a password or broad token.

**Procedure:** Create an ED25519 deploy key for this repository on the VPS.
Add only its public half to the private GitHub repository with read-only
access. Keep the private half readable only by the deployment account. Verify
GitHub's SSH host key using GitHub's published fingerprints before trusting
it.

**Verify:** `ssh -T git@github.com` using the deploy key and a repository
read-only check such as `git ls-remote`.

**Expected:** GitHub recognizes the key and the repository is readable.
**Stop if:** authentication requires a password, broad PAT, or write access.

### 7. Clone and pin the reviewed commit

**Purpose:** Build the known baseline rather than silently deploying newer code.

**Procedure:** Clone `ashkanfthy97-alt/clinic_ai` into
`/home/clinicadmin/apps/clinicai`, fetch `main`, and compare the selected commit
with `origin/main`. The verified baseline is
`187d0ee456593a63f5121d9e5655325a7d4837a3`. If `origin/main` has moved, stop
and review/approve the new commit before deployment.

**Verify:** `git remote -v`, `git branch --show-current`,
`git rev-parse HEAD`, `git rev-parse origin/main`, `git status --short`.

**Expected:** Correct private origin, branch `main`, reviewed SHA, and clean
worktree. **Stop if:** the remote, branch, SHA or worktree differs.

### 8. Install locked dependencies

**Purpose:** Install exactly what the committed lockfile describes.

**Procedure:** In the app directory run `npm ci` as `clinicadmin`. Do not run
`npm install` to rewrite the lockfile.

**Verify:** `npm ci` exits successfully; `git status --short` stays clean.

**Expected:** Dependencies installed without tracked source/lockfile changes.
**Stop if:** lockfile installation fails; diagnose the exact dependency/runtime
problem instead of upgrading packages broadly.

### 9. Create the application environment

**Purpose:** Supply only repository-required server-side settings.

**Procedure:** Inspect `.env.example` and the current server-side environment
reads in the selected commit. Create `.env.local` from scratch on the VPS with
mode `600`; do not copy its sample database URL or weak session placeholder,
and never copy the file into Git. Set `DATABASE_URL` to the local
`clinicai_staging` database, URL-encoding reserved characters in the password,
and `SESSION_SECRET` to a strong random value generated on the server.
`APP_BASE_URL` should be the intended HTTPS domain when patient links are used.
Leave `OPENAI_API_KEY`, `ASSISTANT_OPENAI_MODEL`,
`ASSISTANT_AZURE_SPEECH_KEY`, `ASSISTANT_AZURE_SPEECH_REGION`, and
`ASSISTANT_AZURE_SPEECH_VOICE` unconfigured unless a separate provider/privacy
gate approves them. Keep `AUTH_TRUST_PROXY=false` unless the trusted edge proxy
blocks direct app access and appends its verified peer address to the right of
`X-Forwarded-For`. The app uses only that rightmost valid address; client
supplied prefixes are ignored. For Caddy, keep the app bound to loopback and
verify its `reverse_proxy` trust configuration before setting the flag.

For example, generate the session secret without printing it:

```sh
SESSION_SECRET="$(openssl rand -hex 32)"
printf '\nSESSION_SECRET=%s\n' "$SESSION_SECRET" >> .env.local
unset SESSION_SECRET
chmod 600 .env.local
```

Enter the database connection value interactively in a local editor. Add the
session-secret line exactly once; if rotating it later, replace the old line
interactively instead of appending another. Do not pass secret values as
command arguments or put them in shell history.

**Verify:** `stat -c '%U:%G %a %n' .env.local` and a connection test that does
not print the URL or password.

**Expected:** File owned by `clinicadmin`, mode `600`; provider variables
remain unset. **Stop if:** any secret would be written to Git, logs, shell
history, process arguments or a report.

### 10. Review and apply migrations

**Purpose:** Apply the schema committed with this exact build.

**Procedure:** Inspect every SQL migration in `src/db/migrations/` before
applying it. Confirm the connection targets only the synthetic staging DB.
Then run `npm run db:migrate` as `clinicadmin`.

**Verify:** Migration command succeeds; inspect the Drizzle migration journal
and schema/table list without reading application rows or credentials. The
verified baseline had 7 applied migrations and 19 tables.

**Expected:** Migration journal matches the repository migrations.
**Stop if:** a migration is destructive, unexpected, or fails. Do not run
`npm run db:seed` blindly: the existing seed truncates tables, creates demo
accounts and uses fixed demo passwords. It was intentionally not used for the
verified staging deployment.

### 11. Typecheck, lint and production build

**Purpose:** Validate the pinned code before starting it.

**Procedure:** Run `npx tsc --noEmit`, `npm run lint`, then `npm run build` from
the app directory with the staging environment loaded.

**Verify:** Each command exits zero; `git status --short` remains clean.

**Expected:** Typecheck, lint and production build pass. **Stop if:** any fails;
do not silently edit application code or change the commit as a deployment
workaround.

### 12. Install the persistent ClinicAI service

**Purpose:** Run the built app as a non-root service, including after reboot.

**Procedure:** Install `/etc/systemd/system/clinicai.service` owned by root.
Use `User=clinicadmin`, `Group=clinicadmin`,
`WorkingDirectory=/home/clinicadmin/apps/clinicai`,
`EnvironmentFile=/home/clinicadmin/apps/clinicai/.env.local`,
`Environment=NODE_ENV=production`, and
`ExecStart=/usr/bin/npm run start -- --hostname 127.0.0.1 --port 3000`.
Set `Restart=on-failure`, reload systemd, enable and start the service. Stop
the temporary foreground process only when ready to hand port 3000 to systemd.

**Verify:** `systemctl is-active clinicai`, `systemctl is-enabled clinicai`,
`systemctl status clinicai`, `ss -lntp | grep 3000`, and
`curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/login`.
Run `sudo systemctl restart clinicai` and repeat the checks.

**Expected:** Service active and enabled, `/login` returns HTTP 200, and the
only app listener is `127.0.0.1:3000`. **Stop if:** the service runs as root,
binds publicly, or fails after restart.

#### Optional Gemini staging assistant

The text assistant can use the server-side Gemini adapter by setting
`ASSISTANT_PROVIDER=gemini`, `ASSISTANT_GEMINI_MODEL=gemini-3.8-flash` (or the
currently approved model), and `GEMINI_API_KEY` in the app's server-side
`.env.local` only. Edit that file interactively on the verified staging host;
never pass the key in an SSH command, shell history, browser bundle, chat,
repository, or logs. Keep the file owner `clinicadmin` and mode `600`. Restart
`clinicai` after configuration and verify an appointment-availability question
through the existing assistant UI. Confirm a booking, reschedule, or
cancellation still pauses for the existing explicit confirmation flow. Gemini
receives only appointment tools and safe schedule results; clinical chart,
patient-record, treatment, and medical-history tools remain unavailable to
this provider. Use synthetic staging records only.

**Stop if:** the host identity is not verified, the secret file's ownership or
permissions are unclear, a clinical-data tool appears in Gemini requests, or
appointment writes bypass explicit confirmation. Do not print or capture the
environment file or provider request headers while verifying.

### 13. Verify DNS before Caddy/TLS

**Purpose:** Ensure certificate validation reaches the intended VPS.

**Procedure:** Query public A and AAAA records for the chosen hostname and
compare them with the intended VPS addresses before enabling Caddy. If
Cloudflare proxying is enabled, public A/AAAA answers are Cloudflare edge
addresses, not the origin. This is a proxied result, not by itself evidence
that the origin record is wrong. For initial direct TLS troubleshooting,
DNS-only mode can simplify validation; decide explicitly before changing proxy
mode.

**Verify:** Query at least one public resolver, for example
`Resolve-DnsName <hostname> -Type A -Server 1.1.1.1` from Windows, and inspect
the DNS provider's origin record/proxy status.

**Expected:** DNS/proxy mode is understood and routes validation to the VPS.
**Stop if:** the origin is wrong, records are stale, or an unexpected AAAA
record points elsewhere.

### 14. Install and validate Caddy

**Purpose:** Terminate public HTTP/TLS at the maintained reverse proxy.

**Procedure:** Install Caddy from its official Ubuntu package repository as
documented at <https://caddyserver.com/docs/install>. Configure
`/etc/caddy/Caddyfile` for the intended hostname:

```caddyfile
clinic.ashkan9011.sbs {
    reverse_proxy 127.0.0.1:3000
}
```

Replace the historical hostname if the owner selected another staging
hostname. Validate before reloading or starting the intended configuration:
`sudo caddy validate --config /etc/caddy/Caddyfile`.

**Expected:** Validation reports `Valid configuration`; upstream is exactly
`127.0.0.1:3000`. **Stop if:** validation fails or the configuration binds
the application port publicly.

### 15. Open HTTP/HTTPS and start Caddy

**Purpose:** Allow public web traffic only after ClinicAI and Caddy config are
ready.

**Procedure:** Confirm UFW is active, IPv6 support is enabled, SSH remains
allowed, and the Caddy config validates. Add only `80/tcp` and `443/tcp`:
`sudo ufw allow 80/tcp` and `sudo ufw allow 443/tcp`. UFW should create both
IPv4 and IPv6 rules. Then enable/restart Caddy.

**Verify:** `sudo ufw status verbose`, `sudo systemctl is-active caddy`,
`sudo systemctl is-enabled caddy`, `sudo ss -lntp`.

**Expected:** Inbound allowlist is `22/tcp`, `80/tcp`, `443/tcp` for IPv4 and
IPv6; Caddy listens publicly on 80/443; app remains on loopback 3000; database
remains on loopback 5432. **Stop if:** SSH rule disappears, another inbound
allow rule exists, or `3000`/`5432` is exposed.

### 16. Public acceptance

**Purpose:** Verify DNS, redirects, certificate, proxy and application route
from a client outside the VPS.

**Verify from an external client:**

```sh
curl -sS -I http://clinic.ashkan9011.sbs/
curl -sS -I https://clinic.ashkan9011.sbs/login
```

Expected: HTTP redirects to HTTPS (308 in the verified deployment), HTTPS
certificate validation succeeds, and `/login` returns HTTP 200. Also verify
the DNS answer, `clinicai` and `caddy` active/enabled, UFW IPv4/IPv6 rules,
`127.0.0.1:3000`, and `127.0.0.1:5432`. Do not enable HSTS during initial
acceptance. **Stop if:** DNS, redirect, TLS, login, service state, or listener
checks fail; do not claim external reachability based only on a local request.

## B. Production/permanent VPS checklist

Every item below supplements the staging path. Anything marked
**REQUIRES OWNER DECISION** remains a gate; staging success does not resolve
it.

### Identity and host hardening

- Create completely new production SSH credentials and administrator
  accounts. Never reuse temporary staging passwords, sudo credentials, keys,
  deploy keys or recovery credentials.
- Prove a new key-based non-root sudo session from an independent client before
  disabling root login or password authentication. Keep a recovery session
  open through the change and verify effective `sshd -T` settings.
- Apply current security updates during an approved maintenance window;
  verify package health and reboot only with a recovery plan.
- Verify UFW and any provider firewall independently. Permit only SSH and the
  proxy's 80/443 as needed, including IPv6. Keep 3000/5432 private.
- **REQUIRES OWNER DECISION:** production host region/provider, resource
  sizing, availability target, recovery access and maintenance windows.

### Application, secrets and data

- Pin and review the exact production commit. Use a new production database,
  application role, `DATABASE_URL`, `SESSION_SECRET` and any other secrets.
  Generate secrets on the production host or approved secret manager and keep
  them out of Git, process arguments, shell history and logs.
- Review migrations and backups before every schema change. Do not run the
  existing destructive demo seed in production.
- Keep PostgreSQL local-only and use a least-privilege role. Verify the
  production app binds only to `127.0.0.1:3000` behind Caddy.
- Design automated PostgreSQL backups, encrypted off-VPS copies, retention,
  access control, alerting and a tested restore procedure before real data.
  Verify restore to an isolated target before production approval.
- **REQUIRES OWNER DECISION:** backup frequency/retention, off-site location,
  encryption/key ownership, recovery objectives, monitoring provider and log
  retention. Review logs for credentials and clinical data.
- **REQUIRES OWNER DECISION:** whether/when any real patient data may be
  loaded. Before that gate, review legal basis/consent, privacy notice, access
  controls, encryption, audit, retention/deletion, backups and incident
  handling.

### Provider privacy and security gate

- Keep OpenAI/Azure keys unset by default. A staging approval for synthetic
  data is not production approval.
- Before enabling production providers, obtain explicit owner approval after
  reviewing account eligibility, region, contracts/data-processing terms,
  data residency, retention, logging, model/service configuration, cost and
  failure behavior.
- **REQUIRES OWNER DECISION:** provider accounts, regions/models, permitted
  data categories, retention and the production approval record.

### Availability, TLS and operations

- Verify systemd is enabled, active and runs as the app user. Verify service
  restart and a controlled reboot/recovery before acceptance.
- Verify public DNS A/AAAA and any proxy/CDN mode. Test HTTP-to-HTTPS, the
  certificate chain, `/login`, reverse proxy, firewall, and private app/database
  listeners from an external network after each relevant change.
- Add HSTS only after HTTPS, redirects, certificate renewal and every required
  hostname are verified. Decide `includeSubDomains`/preload separately.
- **REQUIRES OWNER DECISION:** HSTS scope, DNS/CDN proxy mode, uptime/alerting
  targets, on-call owner, rollback procedure and maintenance schedule.
- Confirm the deployment is monitored and that logs/metrics do not expose
  secrets, tokens, passwords, or clinical data. Plan periodic cleanup of
  expired/revoked session and obsolete rate-limit rows; the application does
  not currently schedule that maintenance.

### Account bootstrap/product gate

- The current app provides login but no general public signup. A fresh database
  therefore has no convenient safe bootstrap account. The staging demo seed
  was skipped because it is destructive and uses fixed demo credentials.
- **REQUIRES OWNER DECISION:** design and approve a first-owner bootstrap,
  doctor/staff creation, receptionist creation and patient onboarding policy.
  Do not assume public doctor/receptionist signup is wanted. Decide whether
  bootstrap is a one-time CLI flow, expiring invitation, or another audited
  owner-controlled process before production deployment.

## Safe deployment template references

- Environment variable names are documented in `.env.example`; use it as a
  checklist, not as a production-ready file. Its sample database URL is only a
  local development placeholder.
- The systemd service template is in section A.12. Keep the real environment
  file outside Git with mode `600`.
- The Caddyfile example is in section A.14. It contains no credentials.
- Do not add deployment automation until the manual runbook is repeatable and
  its secret-handling behavior has been reviewed.
