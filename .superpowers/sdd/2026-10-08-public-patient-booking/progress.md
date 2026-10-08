# SDD ledger — plan: docs/superpowers/plans/2026-10-08-public-patient-booking.md
Ruling: Work in C:\clinic-ai on codex/public-patient-booking — user explicitly requested their existing local code and preview — avoid a second checkout.
Pre-flight: OTP authorization feeds shared booking; guest assistant only drafts and never commits; manual and authenticated assistant use the same quota transaction.
Ruling: Treat the user's repeated implementation instruction and objection to the old preview as approval to execute the reviewed scope inline. No additional planning gates.
Task 1: RED: homepage HTTP test returned 307 instead of public 200.
Task 1: public Persian landing page and appointment entry added; original redirect removed.
Task 2: signed device cookie, bounded SMS OTP challenges and scoped grants implemented; OTP delivery stays fail-closed until configured.
Task 3: shared atomic Tehran daily quota applied to guest, portal manual and patient assistant reservation.
Task 4: public manual booking and passwordless portal implemented; migration 0007 applied locally, additive tables only.
Task 5: public assistant can propose from allowed public slots; configured provider absent in local env, path fails closed.
Verification: npm run lint (0 errors/warnings); npx tsc --noEmit; npm run build; local isolated DB suite 143 pass, 1 skipped.
Review: independent reviewer service hit account usage limit; browser local access was denied, so no visual browser verification.
Preview: dev server running at http://127.0.0.1:3000.
