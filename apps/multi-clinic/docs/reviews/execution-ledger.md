# SDD ledger — plan: docs/superpowers/plans/2026-10-12-multi-clinic-platform.md

## Workspace and baseline

Ruling: Continue in `ClinicAI-platform-working-copy` on `codex/network-health-platform` — this is the dedicated separate Git checkout, not the user's original Clinic AI root; preserve its branch and do not create an additional worktree that would omit the untracked approved specs. HEAD before implementation: `e2f3c8b58afd73e069ff84b116763c1098025969`. Baseline `npm run lint` and `npm run build` pass in `apps/multi-clinic`.

## Plan pre-flight conflict scan

| Tasks / task | Shared file or interface | Producer / consumer | Finding and ruling |
|---|---|---|---|
| 1 ↔ 2 | `schema.ts`, `clinic_branches`, public eligibility | Task 1 creates branch and public search; Task 2 creates profile review state and initial branch | Sequenced. Task 1 must keep public query limited to existing fields; Task 2 adds `profileStatus` gate and creates branch. Preserve approved legacy clinics through a migration default, then require `published` for new clinics. |
| 1 ↔ 3 | `schema.ts`, `clinic_branches`, branch public fields | Task 1 creates minimal branch; Task 3 expands it and consumes it for services/schedules | Compatible; Task 3 must extend the table via additive migration and preserve Task 1's public listing fields. |
| 2 ↔ 3 | `schema.ts`, onboarding/owner, initial branch | Task 2 approves clinic and creates initial branch; Task 3 manages branches for active owner | Compatible; Task 3 consumes the initial branch and avoids duplicate default branch. |
| 2 ↔ 4 | notification provider interfaces, password recovery / patient OTP | Task 2 creates staff email recovery; Task 4 creates patient SMS OTP | Distinct provider interfaces and audiences. Keep both fail-closed until configured; no real message delivery. |
| 3 ↔ 4 | `schema.ts`, clinics/services/practitioners/schedules | Task 3 produces bookable slots; Task 4 consumes slots and adds appointments | Sequenced. Slot generation is advisory only; Task 4 must atomically revalidate capacity and daily quota in its transaction. |
| 3 ↔ 5 | role authorization / tenant scope / appointments | Task 3 provides membership scopes; Task 5 consumes them for clinical access | Task 5 adds clinical authorization without widening Task 3 roles; appointments/active membership remain server-checked. |
| 4 ↔ 5 | patient identity/session, clinic scoped patient data | Task 4 creates patient ownership identity; Task 5 consumes patient identity for records | Sequenced and consistent; Task 5 must use opaque patient references and Task 4 session ownership. |
| 4 ↔ 6 | env, compose, DB/migrations | Task 4 adds patient encryption secrets and tables; Task 6 documents/validates final operations | Task 6 runs last and must describe all final envs/migrations. |
| 1 | Search + PWA deliverables | Search contract references later specialties/booking status; PWA caches public shell | Plan inconsistency: current schema has no service/booking availability fields. Ruling: Task 1 returns available public clinic/branch fields and only existing booking status; later tasks enrich results. PWA cache allowlist is limited to static assets and offline shell, never API/private routes; offline search/booking is disabled. |
| 2 | MFA/recovery/media/application lifecycle | Same task adds several independent feature areas and security tests | Broad but coherent onboarding/security milestone. Keep each concern in separate modules/interfaces; no real email, TOTP secret plaintext, or public private media. |
| 3 | Availability/calendar behavior | Schedule tables and time conversion | Self-consistent if branch timezone is authoritative and generated UTC slots are rechecked in booking transaction. |
| 4 | OTP/booking quotas | Challenge, patient HMAC, appointment and concurrency constraints | Self-consistent; ensure a unique DB constraint/transaction enforces global day quota, including canceled successful reservations. |
| 5 | AI tools and clinical records | Role-scoped clinical modules and confirmation lifecycle | Self-consistent if AI provider remains disabled and mock tools cannot write outside tests/development. |
| 6 | VPS runtime docs/checks | Readiness, volumes, secrets, backups | Self-consistent; no connection to a real VPS/domain. |

## Tasks

- [x] Task 1: homepage search and PWA
- [x] Task 2: clinic applications, owner invitation, profile/media, staff MFA/recovery
- [x] Task 3: branch, staff, practitioner, services, availability
- [x] Task 4: OTP patient booking, contact requests, patient workspace
- [x] Task 5: scoped clinical workflows and AI assistants
- [x] Task 6: VPS readiness and operations docs

## Execution records

- User approved the plan and agent-based execution. User added installable web app/PWA as a requirement.

### Task 1 review / fix loop 1

- Base: `236ac46112be32e19fe2430557ff4d4003c41337`.
- Review verdict: spec implementation otherwise compliant; quality needs fixes.
- Important finding: `src/components/public-search.tsx` imperatively disabled the input on empty submit; browser back/forward cache may retain it, trapping the user out of search. Resume implementer to remove mutation and add focused regression. Browser-native install/offline validation remains minor/platform-limited.
- Task 1 remains in progress until scoped re-review.

Task 1: complete (commits 236ac461..02766b5; task review passed after fix round 1; minor browser-native PWA/back-forward testing limitation recorded).
Scoped re-review of Task 1 fix round 1: pass; imperatively disabled input removed, no new breakage; the report covers a handler regression with RED/GREEN evidence. Actual browser bfcache behavior remains a minor limitation.

Task 2: in progress; base `02766b556648458b131bd6a7f705eca3da63ad15`.

Task 2: implementation complete; base `02766b556648458b131bd6a7f705eca3da63ad15`; commit `55779a368eb699c4b15edf20109d210ee2ee02d5`; review pending. Pre-commit self-review found and fixed a risk where profile approval could publish unrelated secondary branches; test verifies private branch stays private and existing public branch state remains unchanged.

### Task 2 review / fix loop 1

- Base: `55779a368eb699c4b15edf20109d210ee2ee02d5`.
- Review verdict: two Important findings and one Minor concurrency finding; review requested changes.
- Important: password-recovery completion throttles per submitted token and does scrypt before validating token, allowing expensive unauthenticated work; fix with request-level throttling and defer hashing until token validation.
- Important: media upload's repeated-group base64 regex can throw `RangeError` for valid 5 MiB payloads; use bounded linear validation and cover real-handler large upload.
- Minor: MFA transaction lock order differs between begin and confirm, risking deadlock; align order.
- Task 2 remains open pending fix and scoped re-review.
Task 2 fix commit `951486890671c77a5df2d2e12433ffd93a9f263d` addresses all three findings (request-level reset throttling/deferred hashing; linear canonical Base64 validation/near-limit handler test; users-first MFA locking). Focused 7/7 and full 17/17 pass; lint, migration check and build pass. Scoped re-review pending.
Task 2: complete (commits 55779a3..9514868; security review passed after fix round 1; limitations recorded).

Task 3: in progress; base `951486890671c77a5df2d2e12433ffd93a9f263d`.
Task 3: implementation complete; base `951486890671c77a5df2d2e12433ffd93a9f263d`; commit `a654936d69d22b5c92cbf30a178f02f5f1dcef9b`; 23 tests and lint/Drizzle/build pass; independent review pending.

### Task 3 review / fix loop 1

- Base: `a654936d69d22b5c92cbf30a178f02f5f1dcef9b`.
- Review found five Important issues: published branch identity edits bypass review; branch-wide schedule/closure forms invalid due required empty selects; practitioner credential approval is not bound to identity/revision; reusable forms remain disabled after first success; branch edits erase buildingName. Fix all with focused RED/GREEN tests. Task 3 remains open pending scoped re-review.


Task 3: complete (initial and fix commits a654936..ff0715f; all five independent-review findings fixed; scoped re-review passed; full suite 31/31 and lint/Drizzle/build passed; live PostgreSQL concurrency/browser interaction limitations recorded).

Task 4: in progress; base f0715fdb6b82a3df63bcbf6abf7e9e4526e3d22.


Task 4: complete (commits 9a35311..da668cc; first review found stale proposal acceptance race, fixed atomically with proposal fingerprint + lock + booking conversion transaction; scoped re-review passed; 35/35 tests, lint/TypeScript/migration/build passed; true independent PostgreSQL session race remains unverified in PGlite).

Task 5: in progress; base da668cc77ac4084c15d5a4280300a60e4d59d5d0.

Task 5: fix round 1/5 at d54a66e: target encounter, chart/revision UI, assistant confirmation UI addressed; readiness mismatch plus chart overwrite and note refresh remained.
Task 5: fix round 2/5 at 2ed7cb9: all production findings addressed, scoped re-review passed. 42 tests/lint/types/Drizzle/build passed.
Task 5: minor (deferred): chart regression changes query encounter but not body encounter; demonstrates merging, not distinct encounters. Final review to triage.
Task 5: complete (commits 24f01a2..2ed7cb9, review clean for production code; evidence limitation recorded).
Task 6: in progress; base 2ed7cb951d8e6a796fa29adc1f304f588d23c3b9.
Task 6: Ruling: fixed Compose media path /app/media while preserving direct local MEDIA_STORAGE_PATH — image guarantees UID1000 ownership only at that fixed mount; avoids arbitrary root-owned custom volume targets. Cost if wrong: operators needing custom container paths must separately extend Dockerfile/mount ownership.
Task 6: implementation verified; readiness/Compose/TCP timeout RED-GREEN; final 45/45 tests, lint/types/Drizzle/build pass. Docker build attempted but daemon returned HTTP500 dockerDesktopLinuxEngine/_ping (no image built). Persian README/environment/backup+restore/monitoring/rollback completed; report task-6-report.md; independent review pending.

Task 6: implementation committed 45e88681182348329c86b04fd8b775cd23210b06 (base 2ed7cb9); review-task-6.diff and task-6-report.md ready for independent review; app clean, approved untracked specs preserved.

Task 6 review fix: add DAC_READ_SEARCH only to temporary /app/media ownership repair so old UID-owned 0700 files/staging can be traversed; normal cap_drop ALL preserved. Static Compose normal/temporary capability models validated with fake env; diff-check pass. Documentation-only, no full suite rerun or runtime claim. review-task-6-fix.diff ready.
Task 6 fix committed 09f1633390269867d4e80381dbeb76ec06cb45f1; working tree clean; independent scoped review pending.
Task 6: complete (45e8868..09f1633; docs repair finding fixed, scoped re-review passed; 45 tests/lint/types/Drizzle/build pass, Docker daemon limitation recorded).

Final review at 09f1633: requires changes (8 Important: login pre-hash gate, invitation pre-hash capability validation/bounded limiter, staff appointment lifecycle/day list, cross-branch practitioner capacity, patient logout, OTP/booking retry recovery, contact fallback with zero combos, patient pagination; 3 Minor: chart distinct encounter test, stale footer, fixed-date tests).
Ruling: retain independently one-use OTP challenges without a newest-only rule — approved concrete plan specifies one-use/expiry/rate limits, not newest-only invalidation — cost if wrong: a later issuance can leave an earlier unexpired challenge usable once.
Ruling: six-task implementation is the approved MVP; advanced filters, inaccurate-listing/support reports, patient account-data requests, staff walk-in creation and rescheduling remain a documented backlog — not concrete continuation deliverables — cost if wrong: additional workflow implementation is required before broad vision completeness, and final report must not claim full vision compliance.
Final fix wave: in progress, base 09f1633390269867d4e80381dbeb76ec06cb45f1. All 8 Important and 3 Minor findings are assigned to one implementer.

Final fix wave: all 8 Important and 3 Minor findings implemented; auth/invalid-capability RED-GREEN, cross-branch stable lock/occupancy, scoped staff lifecycle/day UI, patient logout/retry/contact/pagination and precise cursor/mobile race regressions. Final 57/57 tests (38.54s), lint/types/Drizzle/build pass; independent review pending. Report final-fix-report.md and review-final-fix.diff prepared; Docker/PostgreSQL/browser/provider limits preserved; product commit pending.
Final fix wave committed 302b0b45f62c341b9dd594816dcd6b0bf4dbb1bb (base09f1633); all 31 product files in apps/multi-clinic only; clean working tree and post-commit diff check pass. Independent final scoped review pending; controller owns final GitHub save.

Final scoped review: original 8 Important + 3 Minor addressed at302b0b4; two changed-path P2 defects remain (cross-tab patient identity binding and staff stale-filter refresh).
Ruling: latest user explicitly asked to continue and complete after interruption; these two confirmed regressions are a narrowly authorized follow-up correction task, rather than parking known defects — cost if wrong: one additional focused implementation/review cycle.
Follow-up correction base302b0b45f62c341b9dd594816dcd6b0bf4dbb1bb; original final-fix implementer resumed for both issues.
Residual correction committed `353e2ac` (base `302b0b4`): cross-tab booking identity and staff stale-filter response regressions reproduced RED and fixed GREEN. Auth aggregate-gate test was pinned to a fixed Date after a first full run crossed a 15-minute bucket boundary; no production auth gate change. Focused 8/8 and final full 60/60 tests pass; lint/types/Drizzle/build pass. `final-fix-report.md` and `review-final-residual.diff` prepared for controller review; no push/deploy.

Follow-up correction complete at353e2ac; independent scoped review PASS for identity binding and stale staff responses. All task and final production findings addressed.
Controller final verification at353e2ac: npm test60/60,0 failed/skipped; lint exit0; Drizzle check exit0; production build+TypeScript exit0. Docker/browser/multi-session runtime limitations preserved.
Integration ruling: user explicitly requested final code saved on GitHub in separate apps/multi-clinic folder/current branch; execute authorized fast-forward push only, retain checkout, no merge/deployment.