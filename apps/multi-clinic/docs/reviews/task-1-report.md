# Task 1 implementation report

Status: implemented and committed.
Commit: 236ac46112be32e19fe2430557ff4d4003c41337
Subject: feat(multi-clinic): search clinics and medical buildings
Checkout: C:\Users\Yashilsystem\Documents\ChatGPT\ClinicAI-platform-working-copy
Branch: codex/network-health-platform
Date: 2026-10-12

## Implemented

- Added clinic_branches with tenant clinic FK, branch name, optional building name, city, public address, Asia/Tehran default time zone, and unpublished-by-default publication flag. Generated additive 0003_great_red_shift.sql plus matching Drizzle snapshot/journal.
- Added a pure normalizer with Persian/Arabic yeh and kaf equivalence, whitespace/half-space equivalence, empty-string support, and null for raw inputs over 120 Unicode code points.
- Added listPublicClinicSearchResults(query, limit?) using the same exported Drizzle SQL builder exercised in the integration test. Searches normalized clinic, branch, and building names, uses bound parameters, escapes LIKE wildcards, limits output to 1–100 rows, and returns only public clinic/branch fields.
- Search requires active clinics AND published branches. Suspended/pending clinics and unpublished branches never enter results.
- Added Persian labeled GET search in the home hero and results page, Enter/native form submission, visible focus, 120-character input limit, mobile stacked controls/cards, branch/building/address cards, loading route, recoverable error boundary, explicit invalid/empty-results states.
- Added manifest, original simple geometric PNG icons (192 and 512), production-only service worker registration, install prompt/control plus browser/iOS installation instructions, and shared online/offline status.
- Worker precaches exactly /offline.html and the two PNGs; it never writes runtime responses to cache. Public landing/list document navigation gets the generic offline shell on network failure; API/auth/OTP/workspace/patient/clinical/booking/private routes are bypassed. Other nonallowlisted requests also bypass caching. Search controls disable offline and both UI and shell state that search/booking need internet. There is no implemented booking operation in this task.
- Added exact requested Node/tsx test command, normalization/integration tests, plus focused PWA and home markup tests.

## Approved rulings and adaptation

- The supplied pre-flight ruling permits only presently available public clinic/branch fields; there is no service/booking status schema yet, so no fictional booking status was added.
- Parent explicitly confirmed that Task 1 uses active status + branch isPublished for search. Task 2 will add the separate clinic profile publication gate and apply it to all public listing/detail/search queries. Existing public detail/list helpers remain active-only under that ruling.
- Docker executable exists, but docker ps returned: request returned 500 Internal Server Error for dockerDesktopLinuxEngine API version v1.56. No .env.local or local psql/postgres executable was present. Parent authorized @electric-sql/pglite as a dev-only dependency for real PostgreSQL execution in a disposable in-memory DB. Test refuses DATABASE_URL and TEST_DATABASE_URL, applies all generated migrations, seeds synthetic fixtures, runs the production SQL with actual bound parameters, then closes its DB. No configured external database or real provider was used.
- Read installed Next.js 16.3.6 PWA/page/loading/error/use-router docs. In this version error boundaries use retry rather than the older reset prop; implemented the documented retry.

## Observed RED evidence

1. Exact command: npm --prefix apps/multi-clinic run test -- --test-name-pattern=search-normalization tests/search-normalization.test.mjs
   Exit 1, 1 failure: public search normalizer must exist; observed undefined vs function before search.ts existed.
2. npm --prefix apps/multi-clinic run test -- tests/public-search.integration.test.mjs
   Exit 1, 1 failure: parameterized production search query must exist; observed undefined vs function before query implementation.
3. npm --prefix apps/multi-clinic run test -- tests/*.test.mjs after adding PWA tests before implementation
   Exit 1, normalization/integration passing and both PWA tests failing: service worker must exist, manifest must exist.
4. Home rendering harness initially failed because TSX/CJS default export interop produced an object. Corrected the harness, then reran before UI implementation. It failed on missing action=/clinics in real rendered home markup, proving the missing search form.

## Intermediate findings corrected

- Integration initially expected fixture insertion order, but production intentionally sorts by clinic name. Changed membership assertion to compare sorted slugs, avoiding an unsupported ordering assumption; subsequent database assertions passed.
- First lint found direct state initialization in effect and a window.location.assign navigation warning. Replaced online/standalone tracking with useSyncExternalStore and kept blank search on the native GET form by omitting the empty input from submission. Lint subsequently passed cleanly.
- Self-review found extra EOF blank lines; removed them and checked the staged diff.
- One smoke command initially used the wrong working-directory-relative prefix, and another collided with PowerShell's read-only HOME variable. Corrected command paths/variable names; successful smoke results below are from the corrected command. No product change resulted from these command errors.

## Observed GREEN evidence

- Exact normalization command above: exit 0; 1 pass, 0 fail.
- npm --prefix apps/multi-clinic run test: exit 0; 5 pass, 0 fail, 0 skipped. Last observed run ~3.2 seconds.
  * normalization letters, half spaces, empty inputs, exact 120/121 bounds
  * actual migrated PostgreSQL query: active/published visibility, two clinics sharing normalized building name, normalized clinic name, hidden branch exclusion, SQL injection literal, %/_ wildcard literal, overlong query, row limit, public address/building fields, no extra private fields
  * worker execution in a VM with simulated offline fetch/cache APIs: allowed precache, public offline fallback, private routes and POST bypass, nonallowlisted asset bypass, allowed icon retrieval
  * manifest standalone/RTL and actual PNG IHDR dimensions; public offline shell language/direction and disabled-operation messaging
  * real React-rendered home form markup: action/method, matching label/input, q field, maxLength, submit button
- npm --prefix apps/multi-clinic run lint: exit 0, no errors/warnings.
- npm --prefix apps/multi-clinic run build: exit 0, compiled/typechecked and generated pages successfully on Next.js 16.3.6. Repeated after the Next error-handler correction; final build also passed.
- Production HTTP smoke at localhost:3111: home 200 with search action; manifest 200 application/manifest+json; sw.js 200 application/javascript; offline.html 200.
- git diff --cached --check: exit 0 before commit.
- Self-reviewed changed production code, migration/snapshot, lockfile, and tests. Only apps/multi-clinic files committed; existing unrelated untracked docs left untouched.

## Concerns / practical limits

- Browser-native installation flow, service worker registration in an actual browser, mobile visual appearance, and real-browser network-offline toggling were not exercised. Installability metadata/icon assets and worker offline/cache behavior are automated checks; HTTP serving was smoke-checked. An HTTPS deployment and browser/device review are still appropriate for platform-specific install UX.
- The integration backend is embedded PostgreSQL, not Docker/network PostgreSQL. It exercises generated migrations and production SQL; deployment migration was not run against a real database.
- No published branch is automatically manufactured for old clinics. Results appear when branch records are created/published; branch management is in later tasks.
- Search currently normalizes expressions at query time and caps results at 100. Larger data volumes may later need indexed normalized search fields; this task adds no premature search infrastructure.
- npm install reported 10 audit vulnerabilities (4 moderate, 6 high) in the dependency tree. No unrelated dependency upgrade/audit fix was performed.
- Smoke server used next start, which printed the existing output:standalone deployment warning. Real deployment should use the standalone server entry point. Server is stopped after smoke checks.

## Review fix — blank search return-navigation field state

Fix BASE recorded before changes: 236ac46112be32e19fe2430557ff4d4003c41337
Fix commit: 02766b556648458b131bd6a7f705eca3da63ad15
Fix subject: fix(multi-clinic): preserve search input after blank submit

Important finding addressed: the submit handler directly assigned input.disabled=true for blank input. Browser Back/bfcache could preserve that imperative field state even after the submitting flag reset, leaving search unusable. Removed both the blank-value inspection and field mutation. The form now performs its normal GET to /clinics?q= for blank input; the server normalizes that empty value to the same public listing. Offline prevention and the loading state remain in the handler; enabled/disabled input state is controlled solely by React's offline state.

Regression test captures the actual production form handler while rendering PublicSearchForm in an isolated Node child process. It invokes that handler with online state and a blank-value form field, then asserts the field remains enabled and native GET submission was not prevented. This is executable handler behavior, not a source-text assertion. The test's browser form/navigation boundaries are simulated; it does not exercise real browser bfcache restoration.

Observed RED: npm --prefix apps/multi-clinic run test -- tests/search-ui.test.mjs exited 1, with existing markup test passing and the regression failing: blank search must not leave the input disabled across browser Back; actual true versus expected false.

Observed GREEN after the two-line implementation removal:
- focused search-ui command: exit 0, 2 pass / 0 fail
- full npm --prefix apps/multi-clinic run test: exit 0, 6 pass / 0 fail / 0 skipped
- npm --prefix apps/multi-clinic run lint: exit 0, clean
- npm --prefix apps/multi-clinic run build: exit 0, compilation/typechecking/static generation successful
- git diff --check: exit 0; self-review confirmed only the submit mutation and focused regression test changed

Platform limitation: actual browser Back/bfcache was unavailable in this fix verification. The regression proves the original mutation is absent from runtime handler behavior; a browser/device return-navigation check remains a separate UX check.
