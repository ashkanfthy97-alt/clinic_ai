# Final review fix wave

Base: `09f1633390269867d4e80381dbeb76ec06cb45f1`
Branch: `codex/network-health-platform`
Commit: `302b0b45f62c341b9dd594816dcd6b0bf4dbb1bb`
Date: 2026-10-13
Status: implementation and local verification complete; independent controller review pending.
Scope: product changes only in `apps/multi-clinic/`; no provider, VPS, DNS, deployment, push or pull request action.

## Review mapping

| Finding | Result and evidence |
| --- | --- |
| Important 1: login only counted failures after password work | Atomic request UPSERT before user lookup/scrypt: 5 requests/email, fixed aggregate 100/15 min, trusted-IP 30. Aggregate gate precedes identity creation and bounds arbitrary-email/no-trusted-IP work. RED: correct sixth guess succeeded (200, expected 429). GREEN: sixth correct guess blocked without scrypt; rotated identities bounded; concurrent UPSERT grants exactly five and next window restores access. `auth-request-gates.test.mjs`. |
| Important 2: invalid invitations hashed passwords and rotated token buckets | Fixed aggregate 30/15 min and trusted-IP 10 gate before capability lookup. Capability is validated under FOR UPDATE; hash only after email, expiry, revocation, role, clinic and owner approval checks, for a new account. RED: 35 unknown tokens ran 35 scrypt operations. GREEN: zero hashes, only 30 capability reads, one fixed bucket; invalid email/expired/replay never hash; valid token works. `invitation-request-gate.test.mjs`, existing invitation integration test. |
| Important 3: missing staff lifecycle/day list | New scoped API and Persian workspace page linked from clinic home. Date boundaries use each branch timezone; doctor sees/mutates only assigned appointments, owner/manager/reception own clinic. Explicit transition table, expected-status check, locked membership and appointment/practitioner rows, actor history and safe audit; completion only assigned doctor. Structured operational cancellation reason; no quota-row deletion. RED: handler absent. GREEN: real handler verifies clinic/doctor scope, Tehran midnight boundary, invalid date/status, actor history, live revocation and manual confirmation enabling clinical access. `staff-appointment-lifecycle.test.mjs`. |
| Important 4: shared practitioner double booked across branches | Stable shared practitioner row locked before branch schedule locks/availability; occupied appointments across all branches include both buffers, and redundant booking overlap recheck is not truncated to 100. RED: branch B displayed occupied/buffered time after branch A booking. GREEN: branch B hides overlap/buffer, free later slot remains, second booking rejected; emitted lock SQL verified before schedule lock. `cross-branch-booking.test.mjs` plus existing availability/booking tests. |
| Important 5: no patient logout | Same-origin patient endpoint revokes session and expires HttpOnly cookie; visible patient logout clears appointments/requests/notes/cursors/mobile/code. Client read generation ignores late pre-logout data. RED: handler/state client absent. GREEN: cross-origin blocked, old cookie cannot read appointment/clinical APIs, expired session invalid, late response does not restore private state, real logout button clears rendered data. `patient-logout.test.mjs`, `patient-history-session.test.mjs`, `patient-workspace-client.test.mjs`, `patient-ui-handlers.test.mjs`. |
| Important 6: OTP consumed again after booking failure/new retry key | Memory-only booking client preserves verified mobile session after conflict/network failure; exact intent reuses key, new intent changes key. Both booking and patient login expose resend/change-mobile. Expired session returns to OTP. Mobile change during in-flight verification cannot authorize replacement phone; busy controls prevent changing selection mid-submit. RED: state client absent; in-flight replacement initially marked verified. GREEN: lost response retry uses one verification and same key; new choice distinct key; resend and session expiry recover; actual booking buttons exercise flow. `booking-retry-ui.test.mjs`, `patient-ui-handlers.test.mjs`. |
| Important 7: zero online combinations hid contact form | Only online path gated; eligible published branch retains contact request with optional service. RED: rendered zero-practitioner page omitted contact submit. GREEN: contact/phone/privacy form renders; real request handler accepts optional-service request and inserts zero appointments. `booking-retry-ui.test.mjs`. |
| Important 8: oldest 100 hide latest history/actions | Independent newest-first `(created_at,id)` keyset pagination; validated `limit` 1..100/default20 and independent cursors. Exact PostgreSQL microsecond timestamps preserved, stable UUID tie breaker, patient ownership predicates always retained. UI older/previous/latest controls for each list. RED: limit25 returned100, microsecond cursor skipped80 records. GREEN: >100 appointments/requests fully reachable with no duplicates/leaks, latest cancellation/proposal action data visible, malformed params rejected, cursor independently changes via actual UI button. `patient-history-session.test.mjs`, `patient-ui-handlers.test.mjs`. |
| Minor A: chart distinct encounter test body remained original | Second body explicitly names second encounter; assert persisted dental chart appointment. RED: persisted original encounter instead of expected distinct encounter. GREEN: distinct body/encounter and merged tooth edits verified. `clinical-workflows.test.mjs`. |
| Minor B: footer claimed no patient collection | Accurate Persian footer describes required mobile collection/encryption and restricted patient/clinical access, links privacy. Human-facing copy; no artificial prose test added. |
| Minor C: fixed October fixture relied on actual clock | Booking-time test controls Date for entire fixture and proposal-acceptance handler, keeps explicit Tehran day boundary assertions and closes fixture on failure. GREEN on real handler including successful conversion. `booking-time.test.mjs`. |

## Final verification

- `npm test`: exit 0; **57/57 pass**, 0 failed/cancelled/skipped, 38.54 seconds.
- `npm run lint`: exit 0, zero errors/warnings.
- `npx tsc --noEmit`: exit 0.
- `npx drizzle-kit check`: exit 0, metadata valid; no schema/migration changes.
- `npm run build`: exit 0, production compilation/page generation complete; new staff API/page and patient logout are dynamic.
- `git diff --cached --check`: exit 0; Windows normalization warnings only.
- Post-commit `git diff 09f1633 HEAD --check`: exit 0; working tree clean.
- Runtime: Windows, Node `v26.4.0`, installed Next `16.3.6`; no runtime provider enabled.

Intermediate validation found React ref access during render and duplicate object cursor keys; corrected before final complete rerun. Cursor microsecond loss and mobile-change asynchronous state were reproduced with focused RED regressions and fixed. The first full run passed54; two actual component-handler tests plus mobile-race test bring final suite to57. README verification table updated to57.

## Decisions and remaining limits

- Accepted final-review rulings retained: independently one-use unexpired OTP challenges are allowed; no newest-only rule introduced. Advanced search filters, inaccurate-listing/support reports, patient account-data requests, staff walk-in/phone creation and rescheduling are explicitly backlog in README. No full-vision or production readiness claim.
- Global login/invitation budgets intentionally limit total app work when no trusted proxy exists. High traffic can exhaust these shared windows; tuning/richer anti-abuse controls require separately reviewed deployment capacity decisions. Rate limits do not clear on successful login and expire at fixed windows.
- Booking intent/retry state is memory-only, not persisted across page reload; private data/OTP/session/AI/media protections and static-only PWA cache remain unchanged. Historical notes shown by patient workspace belong to clinics represented on current appointment page, labeled accordingly.
- PGlite verifies actual migrated SQL/handlers, sequential overlap rejection, atomic UPSERT and emitted stable lock order. It does **not** prove true simultaneous independent PostgreSQL transaction behavior; no fake independent PGlite sessions used.
- UI handler harness invokes real components/callbacks with controlled hook scheduling and network responses, plus SSR contact fallback; it is not a real browser/mobile/installability exercise.
- Docker daemon HTTP500 was recorded in Task6. No new container/image/runtime verification is claimed. VPS, TLS/proxy, backup/restore, real PostgreSQL load/concurrency, actual provider setup and browser/PWA runtime remain unverified as documented.
- Review diff: `.superpowers/sdd/2026-10-12-multi-clinic-platform/review-final-fix.diff`. Report/ledger/diff follow the repository's local ignored review-artifact convention; product commit contains app changes only.

## Residual correction after scoped review

Base: `302b0b45f62c341b9dd594816dcd6b0bf4dbb1bb`. Commit: `353e2ac` (`fix(multi-clinic): bind booking identity and staff view refresh`). Two changed-path P2 defects were corrected; no schema or migration changes.

- Cross-tab booking: OTP verification's opaque `patient.id` is held with the verified mobile in memory. Every appointment POST includes `expectedPatientId`; the endpoint validates its UUID shape and compares it with the resolved HttpOnly-cookie identity before booking or quota writes. A switched cookie returns 401, clears the tab's verified state, and requires OTP recovery. The exact booking intent retains its idempotency key. The real OTP/appointment regression showed tab A's retry could previously book for B; after correction it rejects, creates no B appointment, and recovers through A's OTP. `booking-session-identity.test.mjs`.
- Staff day list: initial and transition GETs share a view generation. Date and branch changes invalidate pending responses and clear old rows immediately, while effect cleanup and unmount prevent late JSON or errors from changing the view. Real component regressions previously showed a late day-A transition refresh and branch-A initial read replacing day B/branch B; both now preserve the selected view, with no updates after unmount. An additional RED/GREEN assertion confirms day-A rows disappear as soon as day B is selected. `staff-appointments-race.test.mjs`.
- Auth gate test determinism: during the first full run, `auth-request-gates.test.mjs` crossed the real UTC 15-minute bucket boundary, allowing a new aggregate bucket and exceeding the test's expected scrypt count. It passed in isolation; pinning Date in that test keeps its existing fixed-window assertion deterministic. No production auth gate change.

Fresh verification: focused 8/8; full `npm test` 60/60 with zero failure, skip, or cancellation; `npm run lint` clean; `npx tsc --noEmit` clean; `npx drizzle-kit check` valid; `npm run build` successful. The first full attempt was 59/60 due to the auth test clock boundary; the clean rerun is the completion evidence. Docker, real PostgreSQL concurrency, provider, and browser limitations above remain.

Residual review diff: `.superpowers/sdd/2026-10-12-multi-clinic-platform/review-final-residual.diff`.
