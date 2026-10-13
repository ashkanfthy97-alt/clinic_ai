# Task 3 implementation report

Status: complete, validated and locally committed.

Base: `951486890671c77a5df2d2e12433ffd93a9f263d`.
Checkout: `C:\Users\Yashilsystem\Documents\ChatGPT\ClinicAI-platform-working-copy`.
Branch: `codex/network-health-platform`.
Required subject: `feat(multi-clinic): manage branches and clinic operations`.

All product/configuration/documentation/test changes are under `apps/multi-clinic/`. This report is a parent-requested local execution artifact. No branch switch, new worktree, subagent, push, external message provider, development-database migration or real database access was performed.

## Implemented

- Added manager membership/invitation roles. The existing owner invitation, password, session, MFA and clinic activation flows are retained. Manager accounts also qualify for the existing safe staff recovery flow. Only an active owner may invite managers, doctors or receptionists. Owner and platform-admin role injection are rejected. Invitation creation rechecks owner authority inside its transaction. Owners can list active invitations without token hashes and revoke same-clinic staff invitations.
- Extended `requireClinicMembership` scopes with their authenticating session ID. `assertClinicScope` checks the unforgeable scope brand, current role, active membership, enabled account, live unrevoked/unexpired session and active clinic on every clinic operation. Mutations repeat this check in the transaction and lock the membership authority. Held scopes and otherwise valid session cookies stop authorizing subsequent operations immediately after membership revocation. Revoking a doctor also disables their linked practitioner. Owner/patient membership cannot be revoked through the staff operation.
- Added branch activity, public contact and accessibility fields without changing existing branch identity, `is_profile_branch` or `is_published`. Editing the onboarding branch consumes its existing ID and never creates another default branch. New explicit branches start private. Operation inputs cannot grant publication, and public profile/branch gates are retained.
- Added clinic-scoped practitioner profiles, optional links to active invited doctor accounts, specialties, biography and languages, activity and credential-review state. Owners/managers cannot grant credential verification. An MFA-protected platform review endpoint/screen records actual credential review; changing display identity, specialty or linked account removes verification. No private credential number/document is exposed or introduced.
- Added services with duration (5–480 minutes), optional informational price or inquiry, display currency, notice (0–129600 minutes), buffer (0–240 minutes), maximum advance (1–90 days), booking/cancellation rules and draft/published/paused/archived states. Service/practitioner/branch assignments have composite tenant foreign keys; direct cross-clinic assignment writes fail at the database boundary as well as in application authorization.
- Added branch and practitioner weekly schedules, local breaks, a capacity of one, activity and UTC half-open schedule exceptions for closures, doctor leave and blocks. Required reasons stay in the exception row; audit metadata contains identifiers and outcomes rather than reason text. Schedule exceptions are append-only in this milestone. The API supports up to 20 breaks per rule; the screen edits its first break and preserves/displays additional saved breaks.
- Added authenticated operation handlers and Persian workspace pages for branches, practitioners, services and schedules, with role-specific forms, existing data, empty states, loading, generic error states and access-denied routing. Owners/managers manage catalogs and hours. Doctors see only their active linked practitioner and assigned branches/services, read relevant branch hours/closures, edit their own hours and record their own leave/blocks. Receptionists have operational read/preview access. These screens contain no clinical records, treatment notes or charts.
- Added the branch-local two-day availability preview. Local clocks, exception datetimes and preview dates are interpreted server-side using the selected branch timezone. The preview renders returned UTC instants in that branch's local timezone.
- Added additive migration `0006_friendly_doctor_strange.sql` and matching Drizzle metadata. Disposable migration replay found generated foreign keys preceding their supporting composite unique indexes; reordered those existing index statements before FK creation, retaining the schema/snapshot. No earlier migration was changed.

## Availability contract and approved time semantics

`generateBookableSlots({ branchId, practitionerId, serviceId, from, through })` takes UTC Date instants and returns `{ branchId, practitionerId, serviceId, start: Date, end: Date }` UTC instants. The optional live clinic scope supports internal previews. The optional clock value is a server-side test seam and is not accepted from the HTTP caller.

Public generation requires an active clinic with a published profile, an active published branch, active credential-verified practitioner, published service and every relevant same-clinic assignment. A linked practitioner also requires a currently active doctor membership of an enabled account. Internal preview can inspect a private branch/profile but retains practitioner/service readiness and scope restrictions. No public endpoint exposes private operational data.

The parent approved the following semantics before implementation:

1. Weekdays are 0=Sunday through 6=Saturday. Local schedule starts use minutes 0–1439. Overnight ends explicitly extend beyond 1440 up to 2880, with a maximum rule duration of 24 hours. A screen end clock equal to or earlier than its start means the following day. Breaks use the same local-day coordinate.
2. Branch and practitioner hours are both required and intersected in UTC. Overlapping repeated rules are merged to avoid duplicate slots. Breaks, closures and leave are subtracted as half-open intervals. A closure ending at a slot's start permits that slot; overlap with its duration or post-slot buffer rejects it.
3. Slots step by service duration plus buffer. Both the duration and buffer must fit within the available interval. Notice and advance limits use actual UTC elapsed time. A request spans at most 90 days, and service advance can be configured from 1 to 90 days.
4. Branch IANA timezone defaults to `Asia/Tehran`. Conversion uses the installed runtime's IANA/Intl timezone data and offset candidates around each local date. Nonexistent and ambiguous wall times fail closed. A schedule may have valid endpoints around a DST fold/gap; therefore each generated start/end/buffer endpoint must resolve uniquely and its wall elapsed time must agree with UTC elapsed time. Slots spanning a transition are rejected conservatively.
5. This is discovery only. Task 4 must transactionally recheck availability, current publication/identity/membership/assignment state and conflicting holds/bookings before creating any hold or booking. Task 3 makes no booking or payment claim.

## Observed RED/GREEN evidence

| Cycle | Observed RED | GREEN |
| --- | --- | --- |
| Core tenant/revocation/availability | Three focused cases failed on missing operations/availability modules | Real PGlite-backed services and handlers enforce tenant/role/current authority and generate expected UTC slots |
| Migration replay | PostgreSQL error 42830: composite FK references had no supporting unique constraint yet | Reordered supporting unique indexes; all migrations replay successfully in disposable PGlite |
| Practitioner verification | Missing `reviewPractitionerCredential` export | Owner cannot verify, MFA administrator can verify only matching clinic/practitioner |
| Persian operational screens | Missing operations component | Rendered branch data, role controls, empty doctor state and local time/datetime controls pass |
| Overnight break input | Local 00:00–00:30 break on a 22:00–03:00 rule failed bounds validation | It stores 1440–1470 and preserves the intended next-day local break |
| DST-crossing schedule | Six additional ambiguous or transition-ending slots appeared on New York's fall-back day | Only five uniquely resolvable, transition-free slots are returned |
| Local preview date | Real handler returned 400 for a local preview date | It returns 200 and the expected Tehran midnight/overnight UTC slot |
| Assignment editing | Checked branch count was 0 instead of 1 with the prior behavior restored | Checked selections retain the saved branch |
| Additional breaks on editing | Schedule edit omitted serialized additional breaks | The screen retains remaining breaks and shows their clocks |

The initial focused command covered `tenant-access.test.mjs`, `availability.test.mjs` and `staff-revocation.test.mjs` (3 passed). The next focused command also included `operations-ui.test.mjs` (4 passed at that stage). Additional local preview/selection checks passed together (3 passed); the final UI command passed all three UI cases. The refreshed full suite includes all six Task 3 cases and every Task 1/2 regression.

## Final validation

Commands were run from `apps/multi-clinic/`, with Git checks from the checkout root.

- `npm test`: **23 passed, 0 failed, 0 skipped**, including every Task 1/2 regression and all six Task 3 cases (17.37 seconds on the refreshed run).
- `npm run lint`: **passed**, exit 0 with no errors/warnings.
- `npx drizzle-kit check`: **passed**, `Everything's fine`.
- `npm run build`: **passed**, Next.js 16.3.6 production compilation, TypeScript, page data collection, static generation and dynamic route output.
- `git diff --check` and `git diff --cached --check`: **passed**. Normal Windows LF/CRLF notices were emitted while staging, with no whitespace errors.

Database tests reject external DATABASE_URL/TEST_DATABASE_URL values and construct a fresh disposable PostgreSQL/PGlite instance. Every integration case replays all checked-in additive migrations 0000–0006. No development database was read or mutated.

## Self-review and limitations

Reviewed branch identity/publication preservation, membership/session scope authority, owner-only grants and revocation, doctor assignment restrictions, role-specific screens, informational pricing, credential review, composite tenant FKs, UTC interval intersection/subtraction, Tehran local midnight, overnight clocks/breaks, notice/buffer/advance boundaries, archived/inactive readiness gates, conservative DST semantics, no-store responses, origin checks, safe audit metadata and bounded operation requests. Fixed the migration ordering, midnight-preview interpretation, ambiguous DST slots and hidden-break preservation issues with observed failing regressions. The lint pass initially rejected JSX inside a data-access try/catch; moved rendering outside that catch, with the route error boundary covering render failures.

No Task 3 blocker remains. Docker/container PostgreSQL/VPS behavior was not exercised; the Task 2 report and parent context document the unavailable Docker daemon. PGlite's single connection validates real SQL/services/handlers but does not prove live PostgreSQL multi-connection lock scheduling. Browser interactions were not driven in an interactive browser; component markup/props, conversion arithmetic and real handlers were exercised. IANA behavior depends on the deployment runtime's timezone data. Runtime deployment, booking concurrency, resource allocation and real notifications remain subsequent work. Existing dependency advisories were not changed by this task, and no product dependency was added.

Commit: `a654936d69d22b5c92cbf30a178f02f5f1dcef9b` — `feat(multi-clinic): manage branches and clinic operations`.

Post-commit status: `apps/multi-clinic/` is clean. Only the pre-existing untracked parent plan/spec documents remain; this report lives in the ignored parent-requested execution-artifact directory.

## Fix round 1 — baseline recorded before editing

Fix BASE: a654936d69d22b5c92cbf30a178f02f5f1dcef9b.
Findings: changed published branch review; optional branch-level practitioner scope; identity-bound credential review; repeatable successful forms; building-name preservation.

### Changes and RED/GREEN evidence

1. **Branch publication review.** Branch saves now lock the exact same-clinic branch and compare its public name, building, city, address, timezone, phone, accessibility and activity with the proposed values. A changed branch is atomically unpublished and marked `review_required`, with a `branch.review_required` audit event. Each save advances `review_revision`; no clinic/profile identity or unrelated branch publication is updated. New explicit branches remain private and enter the same review queue. The MFA-protected platform screen shows branch details and submits their expected fingerprint to `/api/platform/clinics/[clinicId]/branches/[branchId]/review`. Approval locks and rechecks that exact branch/revision before republishing only it, clearing its review-required flag and auditing the approved revision. Stale fingerprint requests return 409; owner and administrator sessions without verified MFA return 403.
   - **RED:** a real service save changed public identity/address while `is_published` remained true.
   - **GREEN:** it becomes private/review-required, the unrelated published branch stays public, the clinic profile stays published, and explicit MFA review republishes only the current reviewed branch. The real review handler rejects owner, restricted-admin and stale-page requests and accepts the fresh MFA-reviewed fingerprint.
2. **Branch-level optional practitioner forms.** Owner/manager weekly-hour and closure/block forms now make practitioner selection optional when their empty option means the entire branch. Doctor-only forms still require their own practitioner. The existing server's null practitioner scope is retained for branch hours/closures; doctor null scope and practitioner-less leave remain denied.
   - **RED:** rendered branch-level practitioner selects carried `required`, preventing native browser submission of the valid empty option.
   - **GREEN:** both branch-level selects omit that constraint; real operation handlers accept the ordinary clock/local-datetime payloads and store null practitioner scope. The unrelated availability practitioner select remains required.
3. **Identity-bound credential approval.** Added `identity_revision`, advanced by every owner/manager practitioner save. A save locks the practitioner row, unconditionally clears credential verification in the same update and never carries an old true flag forward. The platform page/mutation carries a SHA-256 fingerprint binding clinic ID, practitioner ID, revision, linked account, display name and specialty. Credential approval locks the row, recomputes this fingerprint and rejects stale pages before updating verification. Audit metadata records the reviewed revision. Restoring the old visible identity does not make an old approval valid again because its revision changed.
   - **RED:** approval from a page preceding an identity change succeeded instead of rejecting. An actual SQL interleaving after the owner's read demonstrated the old save writing its cached true verification back over a newer false value.
   - **GREEN:** stale identity and restored-identity requests reject; the real handler returns 409 for stale approval; fresh review succeeds; the interleaved save always leaves verification false. The regression also records the real practitioner's `FOR UPDATE` read. Every save's clear/increment is one atomic update rather than a later cleanup.
4. **Repeatable operation forms.** `ApiForm` now permits another submission after a successful refresh-based operation; it resets the form and retains the existing pending-request guard. Flows that display one-time invitation/edit capabilities and redirect/one-shot flows retain their completed lock. No browser storage or token persistence was added.
   - **RED:** the real component submit handler, rendered again with retained hook state after its first success, remained disabled and did not send a second operation.
   - **GREEN:** it sends two successful operations and refreshes twice, with its button enabled between them. The test uses a small hook/context/FormData/transport harness to execute the actual handler; it adds no product or test dependency.
5. **Building-name preservation.** The existing/new branch forms expose building name; an explicit empty value can clear it. The save service omits this update field when the caller omitted it, preserving stored values while comparing the same preserved value for publication withdrawal.
   - **RED:** an ordinary branch save omitted the field and changed the stored building name to null.
   - **GREEN:** the building name and unchanged publication survive the save, and the actual public building-search query still returns that branch. The rendered form has the building-name control.

Added additive migration `0007_equal_gauntlet.sql` with branch review flags/revisions, practitioner revision and nonnegative revision checks. Existing branch/profile identities and publication values are not backfilled or altered by the migration. No old migration or schema field was removed.

The first repeated-form harness attempt supplied the same context for Next 16's router and layout contexts; it was corrected to provide the actual router context and null layout context before observing the intended completed-state RED. The first interleaving instrumentation watched the fixture's unused `connect` path; it was corrected to observe the actual PGlite-backed `pool.query` before recording the stale verification RED. No production workaround was introduced for either test-harness issue. The HTML assertion was narrowed to selects whose valid empty option represents branch scope; the availability selector correctly remains required.

### Final fix validation

- Focused command: `node --conditions=react-server --import tsx --test tests/operations-review-fixes.test.mjs tests/credential-review-revision.test.mjs tests/api-form-repeat.test.mjs tests/operations-ui.test.mjs tests/tenant-access.test.mjs` — **12 passed, 0 failed** (including nested regression cases).
- Full `npm test` — **31 passed, 0 failed, 0 skipped**, retaining all Task 1/2 and Task 3 regressions.
- `npm run lint` — **passed**, exit 0, no errors/warnings.
- `npx drizzle-kit check` — **passed**, `Everything's fine`.
- `npm run build` — **passed**, Next.js 16.3.6 production compilation, TypeScript, static generation and dynamic review/operation routes.
- `git diff --check` — **passed**; staged check and commit recorded below.
- Integration cases used only new disposable PGlite instances, replaying migrations 0000–0007 and refusing external database URLs. No development database was accessed.

### Fix self-review and concerns

Reviewed exact same-clinic row predicates, row locking and revision advancement, fingerprint propagation from reviewed page to mutation, branch-only withdrawal/approval, unrelated branch/profile preservation, safe revision audit metadata, building preservation/explicit clearing, valid empty selects, doctor-only scope and repeated form state. The changes are confined to the five findings and their operation/review UI/API/tests, additive migration and app documentation. No provider, product dependency, global publication operation or clinical-data feature was added.

All five findings are addressed. PGlite cannot exercise a real multi-connection PostgreSQL scheduler: the concurrent-save regression injects an adversarial real SQL write between the actual read and save and separately verifies the row-lock query. The unconditional atomic verification clear and locked revision comparison are also reviewed in the production SQL paths. The form test uses the actual handler with retained component state in a hook harness; native empty-option validity is checked from real rendered HTML, while an interactive browser was not driven. Docker/live PostgreSQL/VPS runtime remain unexercised as documented above. These are validation limits rather than an outstanding fix blocker.

Staged `git diff --cached --check`: **passed**, with normal Windows line-ending notices only.

Fix commit: `ff0715fdb6b82a3df63bcbf6abf7e9e4526e3d22` — `fix(multi-clinic): bind reviews and preserve operational edits`.

Post-fix status: `apps/multi-clinic/` is clean. The existing untracked parent plan/spec documents remain; no push was performed.
