# Task 4 implementation report

## Delivered

- Passwordless patient booking with Iranian mobile normalization, one-use OTP challenges, revocable patient sessions, encrypted phone storage, and keyed lookup hashes.
- Public availability and booking APIs with transactional schedule locking and availability revalidation, Tehran-local daily quota enforcement, idempotent retries, appointment status history, patient cancellation rules, and a separate non-capacity-consuming contact request flow.
- Patient appointment workspace, public booking flow, consent/privacy page, and clinic reception request triage with patient acceptance required before a proposed time becomes an appointment.
- Production OTP fails closed unless a real provider is configured. No real SMS provider was configured or contacted. Development/test mock codes are available only outside production.
- Database schema and migrations 0008–0010, environment examples, and Docker Compose configuration.

## Validation

- `npm test`: 35 passed, 0 failed, including the proposal-replacement, race-close rollback, and successful conversion regression.
- `npm run lint`: passed.
- `npx drizzle-kit check`: passed.
- `npm run build`: passed, including Next.js production compilation and TypeScript validation.

## Proposal acceptance race fix

The patient workspace now receives a fingerprint for the exact proposal displayed and sends it when accepting. Acceptance locks the patient-owned request, checks that fingerprint, creates the appointment and conditionally converts the request inside one transaction. If reception closes or replaces the proposal at conversion time, the transaction aborts and leaves no appointment behind.

## Verification limitation

The test database uses PGlite with a shared single-connection adapter. It cannot accurately simulate two independent PostgreSQL sessions contending for the same schedule-row lock. Production booking uses a database transaction, locks the applicable schedule rows, rechecks current availability, and inserts under database uniqueness constraints. A true multi-session contention run still requires a PostgreSQL integration environment.
