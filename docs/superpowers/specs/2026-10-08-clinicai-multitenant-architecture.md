# ClinicAI Multi-Tenant Architecture and Migration Plan

**Status (2026-10-08):** Phases A–B completed locally, including the confirmed Meshgin legacy backfill. Phase C scoping is implemented across the main staff, patient, booking and assistant paths; isolated two-clinic acceptance remains unverified. Phase D registration is implemented but activation is fail-closed behind `CLINICAI_TENANT_ENFORCEMENT_READY=false`. Phases E–G remain open.
**Authority:** `C:\Users\Yashilsystem\.codex\attachments\0ab79091-1f79-49e6-81f1-8b64ae3fc994\Pasted text.txt` (ClinicAI Multi-Tenant SaaS, Registration & Super Admin).
**Scope:** Local repository only. No production/staging infrastructure changes.

## Existing architecture

- Next.js 16 App Router, React 19, TypeScript, PostgreSQL and Drizzle; Persian RTL UI.
- `users` is a global account table with one embedded doctor/receptionist role and a globally unique email. `src/lib/session.ts` persists revocable staff sessions but the session has no clinic context.
- `patients` combines a clinic medical record with identity/contact fields. `patient_accounts` is one-to-one with a patient row. Patient sessions resolve that row but carry no clinic context.
- Appointments, charts, treatments, medical histories, availability, audit records, assistant confirmations, and patient access tokens point to global user/patient IDs without tenant ownership.
- Public booking/OTP/quota tables live in `src/db/booking-schema.ts`; assistant provider limits are in `src/db/provider-limit-schema.ts`. These include per-phone/device abuse state as well as clinic booking state and need separate scoping decisions.
- Protected reads and writes are spread across `src/lib/queries/{appointments,availability,dashboard,patient-portal,patients}.ts`, `src/app/actions/*.ts`, patient portal actions/pages, and `/api/public-assistant`. Tenant checks must be enforced at these server boundaries, not only in page navigation.
- `src/db/seed.mts` truncates core tables. It is expressly excluded from migration and verification workflows.

## Legacy database verification (read-only)

The configured local database was queried using aggregate counts only; no names, contacts, clinical values, credentials, or connection strings were emitted.

| Table | Local rows | Current seed expectation |
|---|---:|---:|
| users | 2 | 2 |
| patients | 6 | 6 |
| patient_accounts | 1 | 1 |
| doctor_schedule_settings | 0 | 1 |
| doctor_working_days | 0 | 6 |
| medical_histories | 6 | 6 |
| appointments | 10 | 6 |
| tooth_records | 192 | 192 |
| treatment_records | 2 | 2 |
| audit_log | 9 | 1 |
| staff_sessions | 1 | 0 (not written by seed) |
| patient_auth_rate_limits | 2 | 0 (not written by seed) |

Other queried booking, portal-token/session, assistant-confirmation, schedule-exception and provider-limit tables were empty. Counts corroborate some demo data but disprove an untouched-seed-only database. They do **not** establish which clinic owns the additional/changed records. No legacy clinic, clinic name, or owner is represented in the schema. Therefore no tenant backfill is safe to perform without an explicit owner mapping.

## Target architecture

1. Add `clinics` with stable slug, display/legal details, lifecycle status, and timestamps.
2. Keep `users` as global login identities during compatibility rollout; move clinic authority to `clinic_memberships(user_id, clinic_id, role, status, created_at)` with roles `owner | doctor | receptionist`. Allow multiple active clinic memberships. Treat `super_admin` as a separate platform role, never a clinic membership role.
3. Add hashed, single-use, expiring, revocable clinic invitations bound to clinic and normalized intended recipient. Acceptance and membership creation are atomic.
4. Separate global patient identity from clinic medical records without auto-merging people by phone/email. Initially create a distinct identity for each explicitly mapped legacy patient row; cross-clinic linking needs a verified, consent-aware workflow. Keep medical history, chart, treatment and appointments clinic scoped.
5. Add explicit `clinic_id` ownership to all clinic data, including patients/medical histories, appointments, availability, treatments, odontograms, audit events, staff/patient sessions, assistant confirmations, and booking state. Keep platform-wide abuse controls distinct where cross-tenant aggregation is intentional and privacy-safe.
6. Resolve clinic context from a configured clinic host/slug or a server-validated active membership. Client-supplied IDs are selectors only; every read/write rechecks membership and role in the server layer or transaction.
7. Include clinic context and membership version in sessions; revalidate active membership and clinic status on each request. Revoke legacy cookies at cutover. Patient context is resolved from the authenticated patient-clinic record, never a submitted patient or clinic ID.
8. Public owner provisioning creates an unverified account, clinic and owner membership transactionally, then grants access only after a configured contact verification succeeds. Without delivery configuration, use a development/test-only adapter and do not mark accounts verified.
9. Interpret the self-service signup as a dentist/clinic owner creating their clinic workspace. Receptionists are onboarded automatically through a recipient-bound invitation from that clinic; arbitrary public role or clinic selection is never accepted.
10. Keep super-admin access separate at `/platform`; bootstrap via a one-time explicit operator process with credential verification and audit. No public flow, email match, or shared default password can grant the role. The owner requests a short-lived, purpose-bearing `read_only` or `read_write` clinic access grant to enter doctor/receptionist/patient areas; show a visible platform-admin banner and link every access/mutation audit event to the grant. Platform access never impersonates a person or silently discloses clinical data.

## Additive migration and compatibility sequence

### B — Schema foundation and explicit legacy mapping

- Add new tables/enums/indexes first; add nullable clinic/identity references to existing clinic data. Avoid table/column drops or global unique constraints that would reject valid cross-clinic identities. Replacing a just-created platform-role index with an active-only partial index preserves all rows and permits revocation followed by a later grant.
- Require a reviewed mapping artifact for each legacy clinic and its staff/data. Record the source snapshot/counts, mapping approval, migration version and resulting row counts without PII. Do not default rows to a newly named tenant.
- In a transaction, create the approved clinic, convert each legacy staff role into a membership, create a separate patient identity per mapped patient row, and fill clinic ownership across dependent tables by existing foreign keys. Validate no orphan or unscoped row remains before enabling tenant reads.
- Make clinic IDs non-null and add composite tenant-aware uniqueness/foreign keys only after validation and application compatibility. Keep prior fields/tables until a later, separately reviewed cleanup migration.
- If ownership is incomplete or conflicting, quarantine the unresolved mapping and stop; do not guess or partially expose records.

### C — Authorization rollout

- Introduce server-only `requireClinicContext` / role-permission helpers. Context must be derived from a valid session and database membership, with an allow-listed active clinic.
- Thread the resolved clinic through actions, queries, assistant contexts/tools, patient portal, registration-independent public booking, OTP/grants and audit operations. Add tenant filters to each query and make transactions check ownership for every referenced ID.
- Add two-clinic tests for guessed patient, appointment, dentist, treatment, chart, session, invitation and assistant IDs; verify all cross-clinic attempts deny without revealing row existence.
- Deploy code that can read/write the old single-tenant flow before turning on mandatory scope; then revoke old session cookies and enable tenant enforcement. No production deploy is authorized in this task.

### D — Owner registration

- Add Persian RTL `/register`, server-side rate limits and atomic retry-safe provisioning. Verify phone/email using a real configured provider before activating the account; otherwise stop at unverified/pending state.
- Never accept platform role or clinic role fields from public input. Public signup creates only clinic owner membership; provider errors are generic and logs contain no contact or credential values.

### E — Receptionist invitations

- Add clinic owner staff-management endpoints/pages, token-hash storage, expiry/revoke/resend states, recipient binding, rate limits and transactional acceptance. Existing users sign in; new users create an account. Do not send actual messages unless an approved provider is configured.
- Doctor onboarding remains explicit; no unrestricted public doctor assignment.

### F — Super Admin

- Add server-checked platform role and a distinct `/platform` area. Provide a one-time CLI/admin bootstrap requiring explicit operator authorization, verified credential and audit event; make repeat bootstrap fail closed.
- Limit directory and diagnostics to necessary metadata. Do not impersonate or browse clinical records silently; enforce purpose-limited audited elevation if separately approved.

### G — Acceptance and regression

- Exercise two-clinic registration, cross-tenant isolation, intended-clinic-only receptionist invitation, expiry/revocation/replay, ordinary-owner denial of platform routes, authorized audited platform actions, and preserved existing doctor/receptionist/patient/booking/chart/assistant behavior.
- Run focused tests per change, then full test/type/lint/build and responsive Persian RTL acceptance with synthetic data and isolated databases. Never run the destructive demo seed on the existing database.

## Authentication and authorization boundaries

- Staff login authenticates a global identity; authorization comes only from the active clinic membership loaded server-side. An embedded legacy `users.role` is compatibility data, not authority after cutover.
- Patient portal sessions bind to a clinic patient record and clinic; every appointment/chart/treatment read checks both identifiers. A patient may be known at more than one clinic without exposing either clinic's record.
- Assistant tool context includes authenticated actor, clinic, and permitted role. Each read/write tool revalidates membership, clinic ownership and patient access inside its database operation.
- Public booking routes resolve the clinic from server-owned host/slug configuration. Clinic ID in request JSON never authorizes access. OTP and device throttles need a documented clinic/global partition to avoid both bypass and unnecessary cross-clinic tracking.
- Platform administrators use a separate platform permission check. Platform role alone grants no silent access to identifiable clinical records.

## Rollback and operational safeguards

- Before any migration that backfills, transforms, deletes, or tightens constraints on existing data, require an operator-created backup and verified restore path. Pure additive tables and nullable FK columns may be applied after confirming no existing row values are changed; verify aggregate counts before and after.
- Prefer forward-only additive migrations. Before tenant enforcement, rollback means disable the new routes/feature gate and leave additive columns/tables intact; do not reverse/drop populated tenant data.
- After registration or tenant data exists, rollback requires a reviewed forward migration or restoring an operator-verified snapshot. Never merge tenants or discard rows as an automatic rollback.
- Gate `NOT NULL`, RLS, and composite-FK enforcement on audited zero-orphan checks. Use bounded lock timeouts and migration preflight counts.

## Execution record

The clinic owner confirmed the existing dataset belongs to **مشگین کلینیک (Meshgin Clinic)**. Additive migration `0010_meshgin_legacy_backfill.sql` assigns the existing local records to that one tenant and creates its clinic memberships; aggregate validation found one clinic, two staff users/memberships, six patients/identities, ten appointments, 192 tooth records, two treatment records, and zero unscoped or cross-tenant mismatches. No personal or clinical record values were printed during validation.

Migrations `0011`–`0013` add owner-registration verification and clinic-specific availability indexes. `/register` provisions a pending clinic and owner, verifies the owner phone with a one-time code, and assigns a unique slug for public booking. Verified registrations remain pending unless `CLINICAI_TENANT_ENFORCEMENT_READY=true`; do not enable that flag until an isolated two-clinic integration suite demonstrates read/write isolation across every route and action. Current local `.env.example` sets the flag to false.

Fresh verification on 2026-10-08: TypeScript and `drizzle-kit check` passed; focused tests passed 63/63; full suite passed 139 with six PostgreSQL integration tests skipped because `CLINICAI_TEST_DATABASE_URL` was not configured. A two-clinic integration test and browser acceptance remain required. Receptionist invitations and Super Admin provisioning/dashboard are not yet implemented, and the platform must not be represented as complete until Phases E–G are delivered and accepted.
