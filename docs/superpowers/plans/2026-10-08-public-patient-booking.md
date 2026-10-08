# Public Patient Booking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the public Persian dental landing page, direct manual/assistant booking, and passwordless patient access in the existing local application.

**Architecture:** Public visitors select a slot without a patient session. OTP verification grants a narrowly scoped server booking authorization; a common transaction commits capacity, daily quota, appointment, and audit together. The public assistant drafts bookings and reads only public availability; authenticated patient and staff boundaries remain enforced.

**Tech Stack:** Existing Next.js 16.3.6, React 19.2.8, TypeScript, Tailwind 4, PostgreSQL, Drizzle; no replacement framework.

**Spec:** docs/superpowers/specs/2026-10-08-public-patient-booking-design.md

## Global Constraints
- Work in C:\clinic-ai and preserve existing local source; local preview is requested, production publishing is not.
- Persian RTL; existing colors #FAF9F7 and #0E5C63 and Vazirmatn; touch targets >=44px, body >=15px.
- One successful booking per patient, verified phone, and shared browser identifier per Asia/Tehran calendar day of creation.
- Cancellation does not replenish quota; failed reservations consume none; midnight Tehran resets it.
- OTP: six random digits, five-minute lifetime, five attempts, resend cooldown 60 seconds; database rate limits.
- Never expose OTP to AI or logs; no hardcoded successful OTP outside an explicitly isolated test provider.
- Public guest cannot read patient records; ambiguous shared-phone records are not merged or disclosed.
- New guest records require no registration or permanent password; portal requires valid phone OTP or existing scoped magic link.
- Missing SMS/AI configuration yields an honest unavailable state and a usable manual alternative.
- Use existing UI components and central Persian copy; read installed Next guides before coding.
- Real clinic names, photos, addresses, reviews, awards, and services must not be fabricated.

## Review Focus
- Midnight across UTC dates must reset quota according to Tehran, not browser timezone.
- Same phone with Persian digits/+98/leading 0 must share a quota.
- Shared phone with multiple records must not expose a list or assign an arbitrary record.
- Concurrent manual and assistant submissions to different doctors must still commit only once.
- Provider delivery failure or slot loss after OTP must not fabricate success or spend quota.

### Task 1: Public landing and booking entry
**Files:** Modify src/app/page.tsx and src/lib/i18n.ts; create src/components/public/public-header.tsx, public-footer.tsx, src/lib/public-clinic.ts, src/app/book/page.tsx; add licensed illustrative assets under public/images.
**Interfaces:** PublicClinic content exports service identifiers, titles, descriptions, and verified contact fields. Header accepts active route and uses /book and /portal/login.
- [ ] Implement the approved compact layout using existing semantic colors; static page must render without database access.
- [ ] Implement mobile navigation and persistent booking action with safe-area padding.
- [ ] Check desktop/mobile layout and keyboard focus; no fake clinic claims; all route links resolve.
- [ ] Stage only files belonging to the task after reviewing the diff.

### Task 2: Atomic OTP and shared browser identity
**Files:** Create src/lib/booking/identity.ts, otp.ts, sms.ts; create src/db/booking-schema.ts and migration; modify src/db/schema.ts and .env.example; test tests/public-otp.test.mjs and public-otp-db.test.mjs.
**Interfaces:** normalizeBookingPhone(value:string):string|null; bookingDay(now:Date):string; getOrCreateBookingDevice():Promise<string>; issueOtp(phone:string, purpose:"booking"|"portal", device:string):Promise<OtpResult>; verifyOtp(challengeId:string, code:string, device:string):Promise<VerificationResult>.
- [ ] Write failing assertions: normalizing "۰۹۱۲۳۴۵۶۷۸۹" and "+989123456789" returns the same canonical phone; before/after 20:30 UTC returns adjacent Tehran days.
- [ ] Write DB tests: sixth wrong attempt fails, expired/replayed code fails, concurrent valid verification consumes once, resend within 60 seconds fails, failed delivery cannot authorize.
- [ ] Run targeted tests and verify expected failure before implementation.
- [ ] Implement challenge HMAC, unique challenge identifiers, server expiry/attempt counters, signed HttpOnly device cookie and short-lived authorization bound to verified phone/device.
- [ ] Extend existing HTTPS n8n adapter with an OTP event; configuration absent returns unavailable; never return the code to the client.
- [ ] Generate additive Drizzle migration and run passing tests against an isolated synthetic database.

### Task 3: Common reservation transaction and daily quota
**Files:** Create src/lib/booking/reserve.ts and rules.ts; modify src/app/actions/patient-booking.ts and the patient booking mutation in src/lib/assistant/tools/writes.ts; tests/public-booking-db.test.mjs.
**Interfaces:** reservePatientBooking(input:{patientId:number;patientAccountId:number;phone:string;device:string;dentistId:number;startAt:Date;requestId:string}, transaction?):Promise<ReservationResult>; verified guest identity provisioning returns exactly one scoped patient identity or an ambiguity error.
- [ ] Write failing DB assertions: two simultaneous bookings to different dentists yield exactly one success; same phone across browser devices is blocked; changing phone on the same device is blocked; retrying requestId returns the same receipt.
- [ ] Assert cancellation does not restore quota, failed capacity check creates no quota row, and the next Tehran day permits a new reservation.
- [ ] Implement quota rows with database unique constraints for patient/day, phone-HMAC/day, device-HMAC/day, plus idempotency.
- [ ] Recheck active patient/doctor and exact capacity in the same transaction; commit appointment, quota and audit atomically. Adapt existing patient booking callers to this service.
- [ ] Handle known PostgreSQL conflicts with stable user-facing errors and bounded retry for serialization failures.
- [ ] Run the tests and inspect that the staff booking path remains independent of patient self-service quota.

### Task 4: Manual guest booking and passwordless portal
**Files:** Create src/app/actions/public-booking.ts, src/components/public/booking-form.tsx and phone-otp-form.tsx; modify src/app/(patient-auth)/portal/login/page.tsx and login-form.tsx, src/app/actions/patient-auth.ts, src/lib/patient-session.ts, src/proxy.ts; tests/public-booking-http.test.mjs and patient-phone-session.test.mjs.
**Interfaces:** Server actions list public available slots, request OTP, verify OTP, submit a booking draft and return a receipt without accepting a client-supplied patient identity. Session authMethod adds phone_otp.
- [ ] Assert unauthenticated drafts cannot book, forged/expired authorization fails, ambiguous portal phone exposes no patient data, private routes still require a valid patient session.
- [ ] Implement service/date/time selection with real availability, Persian validation, pending states, OTP challenge form, final summary and receipt.
- [ ] Preserve input and offer alternate slots if the selected slot is lost; keep verified authorization usable until expiry.
- [ ] Replace visible patient password/activation flow with phone verification; retain existing scoped magic links; revoke sessions on logout.
- [ ] Run session/HTTP tests and existing protected route regression tests.

### Task 5: Public assistant booking draft
**Files:** Create src/app/api/public-assistant/route.ts, src/lib/booking/public-assistant.ts and src/components/public/booking-assistant.tsx; reuse installed OpenAI provider patterns; tests/public-assistant-access.test.mjs.
**Interfaces:** Guest assistant returns public text and a validated booking draft {serviceId,doctorId?,startAt?}; it cannot commit reservations. The booking form performs OTP and invokes the common reservation service.
- [ ] Assert guest requests for patient records, staff operations, or clinical charts cannot execute a tool or return protected data.
- [ ] Implement bounded same-origin input, server public-context lookup, per-browser/IP/global database usage limits and public-only assistant instructions/tools.
- [ ] Keep OTP/name/phone out of model requests; send selected appointment preferences only.
- [ ] Implement user-opened assistant UI that hands a draft to the form; missing provider configuration explains the manual alternative.
- [ ] Run access/limit tests and inspect the authenticated assistant booking still uses the same daily quota.

### Task 6: Integration, local preview, handoff
**Files:** Update docs for setup and tested limitations.
- [ ] Run relevant new tests plus existing auth/booking/security regressions on synthetic data; run TypeScript and production build. Repeat only after new changes or failures.
- [ ] Apply additive migrations only to the confirmed local/synthetic database; never seed or reset unknown patient data.
- [ ] Run the local application on an available loopback port with logs in work; preserve it after the turn.
- [ ] Check homepage, mobile layout, real availability, unconfigured-service errors and protected routes in the browser.
- [ ] Copy only user-facing screenshots/setup notes to outputs; provide the exact working local URL and state which external services still require configuration.
