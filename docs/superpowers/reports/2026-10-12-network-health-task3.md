# Task 3 implementation report

Implemented in `apps/multi-clinic`; no root product files were changed during Task 3.

## Behavior

- Public `/clinics` and `/clinics/[slug]` read only explicitly selected public fields of active PostgreSQL clinics. Pending setup and suspended clinics are excluded.
- Persian login, clinic request and invitation acceptance forms use the existing JSON APIs. Request submission only creates pending applications. Invitation tokens are entered manually and displayed once after creation, never placed in URLs or audit metadata. No automated message delivery is configured.
- `/workspace` resolves the signed-in user's server memberships: platform admins go to platform review; a single membership goes to its clinic; multiple memberships get an authorized clinic selector. Clinic screens repeat server membership/role checks; doctor and receptionist views are read-only.
- Owners can create only doctor/receptionist invitations for the clinic authorized by the server membership guard.
- Platform approval locks a pending application, creates a `pending_setup` clinic and a seven-day hashed owner invite tied by FK/unique constraint to the approved application. Rejection changes application review status and writes a non-sensitive audit event.
- Acceptance checks matching email, expiry and single use, verifies owner invites against platform-admin-reviewed applications, and locks the invitation and clinic. Account creation/join, membership creation, invite consumption, clinic activation and audit are in one transaction. Existing accounts must already be logged in as the invitation recipient. Public inputs cannot choose owner/platform-admin privileges.
- All browser mutation endpoints require JSON and a matching Origin; production requires configured `APP_ORIGIN` and does not trust forwarded headers to select it. Existing bounded body readers and field validation are used, including a 2 KiB review body and 1 KiB logout body. Page identity lookup sanitizes database errors before framework logging.

## Exact files

Modified (paths relative to `apps/multi-clinic`):

- `.env.example`
- `src/db/schema.ts`
- `src/db/migrations/meta/_journal.json`
- `src/lib/http.ts`
- `src/app/layout.tsx`
- `src/app/page.tsx`
- `src/app/globals.css`
- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/logout/route.ts`
- `src/app/api/clinic-applications/route.ts`
- `src/app/api/clinics/[clinicId]/staff-invitations/route.ts`
- `src/app/api/staff-invitations/accept/route.ts`

Added:

- `src/db/migrations/0002_colossal_jackpot.sql`
- `src/db/migrations/meta/0002_snapshot.json`
- `src/lib/tenancy/public.ts`
- `src/lib/platform/applications.ts`
- `src/lib/auth/page-user.ts`
- `src/components/api-form.tsx`
- `src/app/api/platform/clinic-applications/[applicationId]/review/route.ts`
- `src/app/login/page.tsx`
- `src/app/clinic-application/page.tsx`
- `src/app/invitations/accept/page.tsx`
- `src/app/clinics/page.tsx`
- `src/app/clinics/[slug]/page.tsx`
- `src/app/workspace/page.tsx`
- `src/app/workspace/clinics/[clinicId]/page.tsx`
- `src/app/workspace/platform/page.tsx`
- `src/app/access-denied/page.tsx`
- `src/app/loading.tsx`
- `src/app/error.tsx`
- `src/app/not-found.tsx`

This report was also added at repository path `docs/superpowers/reports/2026-10-12-network-health-task3.md`.

## Commands and outcomes

All commands ran from `apps/multi-clinic`, Node v26.4.0, Next 16.3.6:

- `npm run db:generate`: exit 0; generated migration 0002 and snapshot/journal. This is schema generation only. Generated enum ADD VALUE statements were replaced with enum replacement/casts because installed Drizzle's PostgreSQL dialect migrates within one transaction; PostgreSQL cannot use newly added labels for the new default/check before commit.
- `npm run lint`: exit 0, no diagnostics, including the final rerun after the page logging adjustment.
- `npm run build`: exit 0, compiled and TypeScript checked, including final rerun. Public clinic and workspace routes are dynamic; the public landing and forms are static shells.

No tests were added or run. No database migrations were applied. No commit, push, publication, VPS change or live integration was performed.

## Limits and handoff

Build/lint do not prove database transactions, tenant isolation, invitation replay prevention, session expiry, CSRF behavior or browser appearance. Those runtime scenarios and the generated migration remain unverified against PostgreSQL. No patient, appointment, clinical record or AI screens were added.

Task 4 must pass and document exact `APP_ORIGIN` in production, wire the server-only database/secrets into Compose, and update the earlier starter README for the completed identity/UI phase. Public list and admin pending list currently show at most 100 entries; pagination is not implemented. Manual invitation delivery is still required, and abandoned/expired pending setup clinics have no resend/recovery UI in this phase.
