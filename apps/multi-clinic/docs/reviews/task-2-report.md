# Task 2 implementation report

Status: complete; locally committed.

Base: `02766b556648458b131bd6a7f705eca3da63ad15`.
Branch: `codex/network-health-platform` in the existing dedicated checkout.
Required commit subject: `feat(multi-clinic): onboard clinics and manage public media`.
All product, configuration, documentation and test changes are under `apps/multi-clinic/`. No branch switch, worktree, subagent, push, external message or development-database migration was performed.

## Implemented

- Applications validate public/legal names, category, owner contact, optional public details, slug and explicit consent version. Public submissions create only a pending application. An opaque private edit capability is returned once and only its SHA-256 hash is stored. Capability status reads expose only status/review reason. Rejected/request-changes applications can resubmit the same identity with the same contact email. Approved applications cannot edit or create duplicate clinic identities through resubmission.
- `reviewClinicApplication(actor, applicationId, decision)` validates a live, enrolled, MFA-verified platform-admin session and transactionally approves/rejects/requests changes. Reasons are private database content, never audit metadata. Approval retains existing pending-setup/seven-day owner-invitation behavior. Duplicate slug conflicts still return 409 with a generic response.
- Owner invitation acceptance preserves password login, existing-account session requirements, normalized email binding, trusted approved application and role, row locking, expiry, one-use consumption and activation. Revocation is added and enforced in preflight and transaction. A platform-admin revocation endpoint and UI are available.
- MFA is a separate server-only module: RFC 6238 SHA-1, six digits, 30-second steps, narrow adjacent-step tolerance, replay prevention, AES-256-GCM encrypted secrets, eight random one-use recovery codes stored only as hashes, and database-backed attempt limits. New administrators can password-login only into a restricted enrollment state. Sensitive operations require enabled MFA and a verified, live session. Confirmation replaces/revokes the restricted session; subsequent logins require TOTP or a recovery code. Older restricted sessions are directed to MFA login when enrollment already exists.
- Staff password recovery is separate from MFA and applications. Thirty-minute opaque tokens are hashed, consumed once, invalidate outstanding tokens and revoke sessions on success. Only active staff memberships of enabled member accounts qualify. Existing/absent emails receive the same 202 response. The server email adapter has no real provider and stays disabled; no token is issued through that adapter while unconfigured.
- Profile state is independent of operational clinic state: draft, pending_review, published, changes_requested, suspended. The owner edits introduction/contact, languages, amenities/accessibility, FAQ and an explicit onboarding branch, then submits for review. Owner claims cannot create verified attributes; administrator review records only selected genuinely reviewed attributes. Public clinic queries require active and published; search also requires a published branch.
- Added `is_profile_branch` with a partial unique index to identify the onboarding-created branch safely. Existing branches are not backfilled or auto-published. Profile approval affects only the marked onboarding branch shown in review and leaves every other existing branch's visibility unchanged.
- `ClinicMediaStorage` exposes put/getApprovedPublic/delete. Local persistent storage lives outside public assets, uses random opaque filenames and no domain assumptions. JPEG/PNG/WebP are decoded and re-encoded with Sharp, with mismatched MIME, invalid bytes, oversized input and excessive image dimensions rejected; EXIF is removed. Size, dimensions and checksum are stored. Files default to pending_review; public reads check same clinic, approved media, active clinic and published profile every time. Private previews require owner authorization or MFA-verified administrator review and are never routed through image optimization. Reads use no-store and nosniff.
- Per clinic: 5 MiB/file, 20 images, 50 MiB aggregate quota; API limits 30 mutations per 15 minutes. Quota/replacement/deletion use clinic row locks. Replacements are atomic and return to pending review. File errors and transaction rollback clean partial writes; later storage activity cleans incomplete/orphan files older than one hour. Audits contain safe event identifiers/status/byte counts, never file content, alt text, reasons, tokens or secrets.
- Persian RTL screens include explicit privacy/consent, one-time capability copy guidance, review reasons, MFA enrollment/recovery, owner selection/preview/keyboard crop sliders, alt/decorative choices, replacement/deletion/status, profile editing, FAQ controls and admin media/profile review. Public pages render only approved same-clinic media and label clinic claims separately from verified attributes.
- Compose and environment examples add a persistent media volume, configurable private path and server-only MFA key. The image prepares the default media directory for the node user and includes public assets to preserve the existing PWA. Sharp was already present through Next; it is now an explicit dependency with the same resolved version. No database-provider dependency was added.

## RED/GREEN evidence

| Cycle | Expected RED observed | GREEN evidence |
| --- | --- | --- |
| Applications | Missing submit service export | Pending-only submission, correction/rejection/resubmission/approval and privilege-injection checks pass |
| MFA | Missing MFA module | RFC vector, encrypted storage, enrollment, replay, recovery and attempt-limit checks pass |
| Password recovery | Missing recovery module | Equal responses, hashed/expiring one-use tokens and session revocation pass |
| Media storage | Missing storage module | MIME/content/size/isolation/EXIF/quota/cleanup checks pass |
| Crop helper | Missing crop helper after deleting the premature implementation | Bounded crop coordinates and invalid dimensions pass |
| Replacement at quota | Media-unavailable failure at full quota | Atomic replacement removes old row/file without increasing quota |
| Approved application status | Edit capability invalidated by approval | Read-only approved status works while resubmission remains denied |
| Verified-field UI | Zero checkbox choices instead of two | Labeled checklist SSR check passes |
| Duplicate slug | Handler returned 400 instead of preserved 409 | Handler returns 409 and transaction creates no extra clinic |
| Private secondary branch | Profile review changed private branch to public | Marked onboarding branch publishes, private stays private, existing public stays public |

Additional real-handler regression checks cover invitation expiry/revocation/email/role/replay, member password login, MFA absence/wrong/reused codes, restricted/enrolled sessions, authenticated private previews, public safe response headers and upload attempt limits. Owner controls have server-rendered markup checks. A real MFA handler check initially failed because the disposable pg adapter reconstructed duplicate selected column names from object rows; using PGlite's native array-row mode fixed the test adapter, with no production workaround.

## Final validation

All commands ran from `apps/multi-clinic/` unless noted.

- `npm test`: **14 tests passed, 0 failed** on the final run, including all Task 1 search/PWA tests and eight Task 2 cases.
- `npm run lint`: **passed, no errors or warnings**.
- `npx drizzle-kit check`: **passed** (`Everything's fine`).
- `npm run build`: **passed**, including TypeScript, static generation and all new dynamic routes.
- `git diff --check`: **passed**; only normal Windows line-ending notices appeared.
- Every database integration test replays all additive migrations (0000–0005) into a new disposable PostgreSQL/PGlite instance. Tests reject external DATABASE_URL/TEST_DATABASE_URL values. The development database was never used.

## Rulings and limitations

1. Parent-approved applicant authentication ruling: use an opaque private edit capability because real email delivery is disabled. It is shown once with copy guidance, held only in current page state and never placed in persistent browser storage or logs. Possession permits status/reason access and correction of the same contact email; losing it has no automated recovery in this milestone. Status remains available after approval; editing does not.
2. Parent-approved MFA ruling: initial password login is restricted to enrollment; sensitive admin operations remain closed until confirmation establishes an elevated session. Existing restricted sessions cannot bypass that gate.
3. Branch privacy ruling: no existing branch is inferred to be the initial branch. A marker identifies the branch created through onboarding/profile completion, and approval changes that branch only. Existing visibility flags are retained verbatim.
4. Conservative operational choices: 20-file/50 MiB quotas, 30-minute staff recovery, eight recovery codes, five MFA attempts per 15 minutes, and one-hour stale-file cleanup are documented constants. Normal profile edits withdraw publication during review; a separate published snapshot is not maintained.
5. Existing active clinics migrate to draft and remain hidden until explicit profile review. The operator must supply an independent 64-hex-character MFA encryption key and a private writable media directory; the default Docker volume path is prepared for the node user. Custom container media paths require matching volume ownership.
6. Docker/container PostgreSQL/VPS runtime was not exercised (Task 1 documented an unavailable daemon); only disposable migrated PostgreSQL/PGlite integration and the local production build were exercised. Browser cropping/upload interactions were not run in an interactive browser; crop arithmetic, rendered controls and real server handlers were checked.
7. Real SMS/email/AI providers remain absent. Staff recovery delivery intentionally does not work until a server adapter is configured. No public file-serving fallback exists when media storage is unconfigured.
8. Dependency installation reported 10 advisories (4 moderate, 6 high). The resolved dependency versions were unchanged; Sharp was promoted from an existing optional/transitive dependency. Broader dependency remediation is outside this task.

## Self-review

Reviewed application identity/role boundaries, invitation invariants, MFA/session authority, token hashing/encryption, public/private query projections, file names and directories, media authorization/isolation, transaction rollback and quota accounting, cache/image-optimizer behavior, explicit verification claims, branch publication and audit content. Fixed the duplicate-slug compatibility issue and the secondary-branch publication issue with observed RED/GREEN regressions. Sanitized session-resolution errors to prevent credential-verifier query parameters reaching framework logs. No known Task 2 implementation blocker remains.

Commit: `55779a368eb699c4b15edf20109d210ee2ee02d5` — `feat(multi-clinic): onboard clinics and manage public media`.

Post-commit status: `apps/multi-clinic/` is clean; only the pre-existing untracked parent plan/spec documents remain.


## Fix round 1 — baseline recorded before editing

Fix BASE: `55779a368eb699c4b15edf20109d210ee2ee02d5`.
Findings: bound password-reset requests independently of token and defer expensive password hashing until locked token validation; replace the large Base64 regex with linear validation and test a real near-limit upload; align MFA enrollment row-lock ordering.

### Changes and RED/GREEN evidence

1. Recovery completion now uses a fixed server-controlled aggregate bucket: `password_reset_request`, maximum 30 requests per 15 minutes. It is independent of token text and bounds direct service callers and requests without a trustworthy client address. When the completion handler supplies a Request and AUTH_TRUST_PROXY is configured, a second per-IP limit permits 10 requests per 15 minutes. The aggregate check runs first, so random tokens or untrusted forwarded addresses do not produce arbitrary new buckets. All denied/invalid capabilities retain the same generic 400 body; session revocation and one-use semantics are preserved.
   - **RED:** a real-handler test with 35 distinct syntactically valid random tokens observed 35 actual native scrypt invocations instead of zero. This test spies on the real crypto implementation, with no injected production hash stub.
   - **GREEN:** the same 35 requests invoke zero scrypt calls, create exactly one aggregate reset bucket and perform only 30 token lookups. A configured trusted IP permits only 10 lookups. A valid reset invokes scrypt exactly once, updates credentials and revokes sessions; replayed and expired tokens do not hash again. Password hashing now occurs inside the transaction, after both token/account locks and unconsumed/unexpired/enabled-member validation.
2. Media upload no longer uses the repeated-quartet Base64 expression. It bounds encoded length, decodes once, bounds decoded bytes, and requires exact canonical Base64 re-encoding equality. This is a bounded linear check and rejects permissive decoder inputs such as whitespace, malformed alphabet/padding and noncanonical trailing bits. Existing content-decoding, MIME, quota and size enforcement is unchanged.
   - **RED:** a real authenticated handler request containing a valid PNG larger than 95% of the configured 5 MiB maximum returned 400 instead of 201.
   - **GREEN:** the same fixture now returns 201/pending_review and creates one media row. Trailing whitespace, malformed Base64, fake declared MIME and decoded size above 5 MiB return 400 and create no additional rows.
3. MFA begin, confirm and code-consumption transactions use a shared user-row locking helper, validate the locked administrator, then lock its MFA row. Enrollment now explicitly locks the existing MFA row before update.
   - **RED:** recorded actual transaction SQL showed begin locking users and confirm locking admin_mfa in different order.
   - **GREEN:** recorded transaction SQL for begin, confirm and consume is consistently users then admin_mfa. The first instrumentation attempt only watched a fake pool connection and captured no locks; this was corrected to observe the actual PGlite-backed query method before confirming the expected RED. No production workaround was used.

### Final fix validation

- Focused command: `node --conditions=react-server --import tsx --test tests/password-reset-abuse.integration.test.mjs tests/clinic-media-upload.integration.test.mjs tests/mfa-lock-order.integration.test.mjs tests/staff-password-recovery.test.mjs tests/platform-admin-mfa.test.mjs tests/clinic-media.test.mjs` — **7 passed, 0 failed**.
- Full `npm test` — **17 passed, 0 failed**.
- `npm run lint` — **passed**, no errors/warnings.
- `npx drizzle-kit check` — **passed**, no migration changes required.
- `npm run build` — **passed**, including app TypeScript, static generation and dynamic routes.
- `git diff --check` — **passed**; normal Windows line-ending notices only.
- Database cases used only new disposable PostgreSQL/PGlite instances, replaying all checked-in migrations and refusing external database URLs. No development database was accessed.

### Scope and limitations

Changes are limited to the recovery service/handler, media handler, MFA module, three focused integration tests and app README. No provider, dependency, schema, domain or public-storage fallback was added. The aggregate reset budget is deliberately shared across users; operators should account for this availability tradeoff when scaling. AUTH_TRUST_PROXY must still be enabled only for a proxy that overwrites forwarded addresses. The MFA test validates real query lock order, but PGlite's single-connection adapter does not exercise a live multi-connection PostgreSQL deadlock scheduler. Docker/VPS and interactive browser behavior were not exercised, as previously reported. All three review findings are addressed; no known fix blocker remains.

Fix commit: `951486890671c77a5df2d2e12433ffd93a9f263d` — `fix(multi-clinic): harden recovery media and MFA transactions`.
Post-fix commit: `apps/multi-clinic/` worktree is clean.
