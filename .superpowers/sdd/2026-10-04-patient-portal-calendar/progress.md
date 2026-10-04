# SDD ledger — plan: docs/superpowers/plans/2026-10-04-patient-portal-calendar.md

Ruling: Proceed in the authorized project directory because C:\clinic-ai has no .git repository and no isolated worktree can be created; commits/checkpoints cannot be recorded. Cost if wrong: changes lack version-control rollback history.
Pre-flight: Task 1 produces pure availability slot logic consumed by Tasks 3, 4, and 6; use Date-based UTC instants from existing clinic-time helpers and project them to Tehran local dates at query boundaries.
Pre-flight: Task 2 produces separate patient accounts/tokens and schedule tables consumed by Tasks 3, 5, and 7; keep patient identity distinct from staff users and use incremental Drizzle migration.
Pre-flight: Task 4 consumes Task 3 schedule persistence; shared query engine derives windows from the same schedule and rejects conflicts before booking.
Pre-flight: Task 6 consumes Tasks 4 and 5; server derives patient identity solely from patient session and portal busy projection contains no appointment or patient IDs.
Pre-flight: Task 7 consumes patient accounts, sessions, and treatment records; token redemption is single-use and link raw token must be in fragment, then removed from address bar before server action.
Task 1: complete (tests: 4/4 new, 17/17 full suite; RED on missing module, GREEN after implementation).
Task 2: complete (Drizzle generated additive 0001 migration; npx tsc --noEmit and npm run lint passed; migration generation required a temporary Node os.userInfo shim due to the Node 26 Windows runtime issue; shim removed).
Task 3: complete (doctor schedule editor, persistence, server-side validation, and role access).
Task 4: complete (shared slot query and exact-slot booking for staff; 90-minute appointments derive end time server-side).
Task 5: complete (separate signed patient session, password login, activation and one-time access-link redemption).
Task 6: complete (patient-only portal/calendar/booking/chart with anonymous busy windows and session-derived identity).
Task 7: complete (24-hour hashed single-use links, treatment completion/retry flow, n8n SMS adapter; live provider configuration remains outstanding).
Task 8: implementation and verification complete; migrations applied locally and the non-destructive demo-account setup configured PAT-0001 login. Browser QA and n8n credentials remain handoff items. Verification: TypeScript, lint, 31 tests, and production build pass.
Ruling: Do not run destructive `npm run db:seed`; the local database contains an older demo fixture. The narrowly scoped `db:setup-demo-patient` script was adjusted to accept either known PAT-0001 demo fixture, without changing patient data, and sets only that account's local demo password.
