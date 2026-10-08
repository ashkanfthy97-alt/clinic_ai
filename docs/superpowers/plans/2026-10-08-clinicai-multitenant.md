# ClinicAI Multi-Tenant SaaS Implementation Plan

**Goal:** Convert ClinicAI into a clinic-isolated SaaS while preserving the existing single-clinic workflows and protecting clinical records.

**Architecture:** Global user identities gain clinic memberships; each clinic-owned record receives explicit tenant ownership; patient identity is separated from clinic medical records without automatic identity merging. Server-derived clinic context is enforced at every data boundary, with owner registration, recipient-bound invitations, and a separately authorized platform-admin surface.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, PostgreSQL, Drizzle, current Persian RTL components and session infrastructure.

**Spec:** `docs/superpowers/specs/2026-10-08-clinicai-multitenant-architecture.md` and user-provided ClinicAI Multi-Tenant SaaS, Registration & Super Admin specification.

## Global constraints

- Preserve current landing page, public booking, dental chart, assistant and doctor/receptionist/patient workflows.
- Tenant authority is always loaded and checked server-side; a submitted `clinicId` never authorizes access.
- Public signup creates only a clinic owner; Super Admin is bootstrapped explicitly outside public registration.
- Do not assert contact verification without successful configured delivery; do not send email/SMS without approved provider configuration.
- Do not run destructive seed scripts, reset local changes, push, deploy, or touch VPS/staging/production infrastructure.
- Never emit credentials or sensitive clinical data in logs, reports or tests.

## Review focus

- Cross-clinic IDs in every query/action/assistant tool: deny with no row-existence leak; prove with two-tenant tests.
- Multiple clinic memberships and active-clinic switching: resolve only current server-verified membership; prove forged selector is denied.
- Patient identity duplicates/shared family contacts: do not auto-link; prove migration and registration create isolated clinic records unless a verified linking flow explicitly authorizes it.
- Invitation replay, expiry, revocation and recipient mismatch: atomically deny; prove lifecycle tests.
- Contact provider unavailable or rate-limited: keep owner unverified and provisioning retry-safe; prove fail-closed tests.
- Session role/membership/clinic deactivation after cookie issuance: deny immediately; prove revocation and revalidation tests.

## Phase A — Architecture and legacy ownership review

- [x] Inspect current schemas, staff/patient sessions, assistant context, public booking, and tenant-dependent query/action surfaces.
- [x] Compare local database aggregate counts against `src/db/seed.mts` without exposing row values. Record discrepancies and ownership limits in the architecture spec.
- [x] Save the architecture, tenant ownership, migration/backfill, auth boundaries, compatibility risks, and rollback strategy in `docs/superpowers/specs/2026-10-08-clinicai-multitenant-architecture.md`.
- [x] Save this seven-phase execution plan.
- [ ] Obtain explicit owner mapping for the existing non-seed-only local records before Phase B backfill. Do not guess.

## Phase B — Multi-tenant database foundation

**Files:** `src/db/schema.ts`, new Drizzle migration and snapshot/journal, focused migration tests, status report.

- [x] Add clinics, clinic memberships, platform roles, purpose-limited audited platform access grants, recipient-bound hashed invitations, patient identities, and tenant ownership links additively.
- [x] Add nullable tenant references to all clinic-owned records first. Preserve legacy keys/columns and all current application changes.
- [x] Apply empty tables/nullable references to the configured local database; before/after aggregate counts confirm existing row counts are unchanged and no legacy row was assigned.
- [x] Add schema-contract tests for table/constraint presence and migration non-destructiveness.
- [ ] Backfill only from an explicitly reviewed legacy mapping; do not map unconfirmed data. Validate every dependent relation and zero orphan/unscoped counts transactionally.
- [ ] Apply non-null/composite tenant constraints only after data and application compatibility checks. Migration must be retry-safe and never truncate/delete.
- [ ] Verify against an isolated test database when `CLINICAI_TEST_DATABASE_URL` is configured; it is currently absent. Tenant backfill also requires an operator-verified backup/restore path and explicit ownership approval.

## Phase C — Tenant-aware authorization

**Files:** `src/lib/session.ts`, `src/lib/patient-session.ts`, new clinic context/permission modules, query modules, server actions, patient portal, assistant context/tools, public booking APIs, focused isolation tests.

- [ ] Resolve clinic from server-validated active membership or server-resolved public slug; add clinic to session context and revoke incompatible legacy sessions on cutover.
- [ ] Enforce clinic scope at query/mutation boundaries, including all joined IDs, transaction rechecks, audit logs, patient portal and assistant tools.
- [ ] Scope patient sessions to clinic patient records; maintain distinct patient identities without cross-clinic clinical-record visibility.
- [ ] Add two-clinic IDOR-denial tests for patient, appointment, dentist, chart, treatment, availability, portal session and assistant tool operations.
- [ ] Verify existing booking quotas retain the required one-booking-per-day rule while clinic-specific rows and abuse limits receive explicit scoping.

## Phase D — Public owner registration

**Files:** Persian RTL `/register` routes/components, provisioning/auth modules, schema/migrations as needed, abuse controls and tests.

- [ ] Add retry-safe transactional user, clinic and owner membership provisioning.
- [ ] Add real contact verification only when a provider is configured; provide a development/test adapter that cannot mark production users verified.
- [ ] Rate-limit attempts, prevent duplicate clinic creation, return generic safe errors, and ignore client-requested privileged roles.
- [ ] Test verification, replay, retry, duplicate submission, rate limit, provider outage, and public Super Admin denial.

## Phase E — Receptionist invitations

**Files:** owner staff-management UI/actions, invitation service, migrations if required, tests.

- [ ] Create, resend, revoke and expire invitations with random raw tokens shown only once and hashes stored at rest.
- [ ] Bind invitations to clinic and intended recipient; atomically consume and create/reuse a global user plus receptionist membership.
- [ ] Deny recipient mismatch, replay, expiry, revoked tokens, cross-clinic acceptance and unauthorized inviter roles.
- [ ] Do not send real messages without approved delivery-provider configuration; document doctor onboarding as owner-controlled.

## Phase F — Super Admin

**Files:** separate platform auth/permission module, one-time bootstrap command, `/platform` routes/components, audited administration operations and tests.

- [ ] Add distinct platform role, fail-closed explicit one-time bootstrap with verified credentials, operator authorization and audit.
- [ ] Build clinic/user/membership directory, status controls and security/registration audit visibility with minimized clinical data.
- [ ] Enforce server-side platform checks; ordinary owners are denied. No email-match bootstrap, public grant, shared default password or invisible impersonation.
- [ ] Audit every administrative write; if clinical record access is needed, require separately approved purpose-limited elevation.

## Phase G — End-to-end acceptance

- [ ] Verify two independent clinic registrations and data isolation across staff, patient, booking, chart, assistant and portal boundaries.
- [ ] Verify invitation intended-recipient flow plus expiry, revocation, replay and cross-clinic denial.
- [ ] Verify ordinary-owner platform denial and authorized audited Super Admin operations.
- [ ] Run focused tests per phase, then full test suite, TypeScript, ESLint, production build, migration consistency, and synthetic-data desktop/mobile Persian RTL acceptance.
- [ ] Update project status and record one focused commit per completed phase; never include or stage unrelated existing work.

## Current execution status — 2026-10-08

- Phase A: architecture and migration approach documented.
- Phase B: additive schema and verified Meshgin ownership backfill are applied locally (migrations `0008`–`0013`). Existing clinic records were assigned to Meshgin only after the owner confirmed its name. No destructive seed/reset was used.
- Phase C: tenant context, staff/patient sessions, staff queries, appointments, availability, chart/treatment writes, patient portal, public booking, public assistant, and assistant read/write confirmation paths now carry and check clinic ownership. Remaining two-clinic database acceptance has not run because `CLINICAI_TEST_DATABASE_URL` is not configured; review every path and run the isolated suite before declaring this phase complete.
- Phase D: Persian owner signup, phone OTP, pending tenant/user/membership provisioning, anti-abuse limits, and clinic-slug public booking are implemented. New signups remain pending after phone verification unless `CLINICAI_TENANT_ENFORCEMENT_READY=true` is explicitly set. Keep it false until Phase C's two-clinic isolation suite passes.
- Phases E and F remain unimplemented: receptionist invitation management and Super Admin bootstrap/dashboard/access workflows are not available yet.
- Phase G remains open: isolated multi-clinic acceptance, full verification, UI acceptance and current reports are outstanding.

Last verification: TypeScript passed; `drizzle-kit check` passed; focused suite passed 63/63; full suite passed 139 with 6 database integration tests skipped because no isolated test URL is configured. ESLint found a landing-page internal anchor; it was converted to `next/link` and needs a fresh lint run. Do not claim tenant isolation or clinic registration activation is fully accepted until the isolated integration suite passes.
