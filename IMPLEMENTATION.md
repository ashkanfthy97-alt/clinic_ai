# ClinicAI — Component Implementation Plan

Companion to `DESIGN.md` (approved). Maps the design system onto the existing codebase:
Next.js 16 App Router · React 19 · Tailwind CSS 4 · Drizzle/PostgreSQL.
**Persian RTL product** (`lang="fa" dir="rtl"`): all user-facing text Persian via
`src/lib/i18n.ts`, code identifiers English. Vazirmatn (UI) + Markazi Text (display).
**No code in this document** — files, responsibilities, routes, and order only.

---

## 1. Final folder structure

```
src/
├─ app/
│  ├─ layout.tsx                      # root: fonts (Geist + Fraunces), <body> classes
│  ├─ globals.css                     # @theme tokens (DESIGN.md §2–3) + base styles
│  ├─ (auth)/
│  │  └─ login/
│  │     ├─ page.tsx                  # login screen (redirects if session exists)
│  │     └─ login-form.tsx            # client component
│  ├─ (app)/                          # shell group: sidebar + topbar wrap everything
│  │  ├─ layout.tsx                   # AppShell (server) — role from session
│  │  ├─ dashboard/
│  │  │  ├─ page.tsx                  # role router: renders doctor OR receptionist dashboard
│  │  │  ├─ doctor-dashboard.tsx      # server component (async data)
│  │  │  ├─ receptionist-dashboard.tsx
│  │  │  ├─ schedule-timeline.tsx
│  │  │  ├─ alerts-card.tsx
│  │  │  ├─ arriving-today-table.tsx  # receptionist; row action buttons (client)
│  │  │  └─ needs-confirmation-card.tsx
│  │  ├─ appointments/
│  │  │  ├─ page.tsx                  # calendar/week view (post-MVP if cut)
│  │  │  └─ new-appointment-dialog.tsx
│  │  ├─ patients/
│  │  │  ├─ page.tsx                  # list + search
│  │  │  ├─ new-patient-dialog.tsx
│  │  │  └─ [patientId]/
│  │  │     ├─ page.tsx               # Overview tab (default)
│  │  │     ├─ layout.tsx             # profile header + alert banner + tabs
│  │  │     ├─ chart/
│  │  │     │  ├─ page.tsx            # Dental chart tab
│  │  │     │  ├─ odontogram.tsx      # quadrant grid (client)
│  │  │     │  └─ tooth-panel.tsx     # side panel / bottom sheet (client)
│  │  │     ├─ appointments/page.tsx
│  │  │     └─ treatments/page.tsx
│  │  └─ actions/                     # server actions colocated per domain
│  │     ├─ auth.ts                   # login, logout
│  │     ├─ patients.ts               # create/update patient, notes, medical history
│  │     ├─ appointments.ts           # create, confirm, check-in, complete, cancel, no-show
│  │     └─ chart.ts                  # tooth status + note upsert
│  ├─ api/auth/logout/route.ts        # POST only
│  └─ page.tsx                        # → redirect to /dashboard or /login
├─ components/
│  ├─ ui/                             # design-system primitives (no domain knowledge)
│  │  ├─ button.tsx
│  │  ├─ badge.tsx                    # dot + label variant
│  │  ├─ card.tsx                     # card + card-header + card-body
│  │  ├─ input.tsx  ├─ textarea.tsx  ├─ label.tsx  ├─ field-error.tsx
│  │  ├─ select.tsx                   # native select, styled
│  │  ├─ dialog.tsx                   # modal (booking/cancel confirm)
│  │  ├─ toast.tsx  └─ toaster.tsx
│  │  ├─ tabs.tsx                     # link-based tabs (URL-driven)
│  │  ├─ table.tsx                    # table, row, cell primitives
│  │  ├─ skeleton.tsx
│  │  ├─ empty-state.tsx              # serif headline + sentence + action
│  │  ├─ avatar.tsx                   # initials on tint
│  │  └─ search-input.tsx             # topbar + page-level search
│  ├─ layout/
│  │  ├─ sidebar.tsx                  # desktop + icon-rail + mobile drawer (client)
│  │  ├─ topbar.tsx
│  │  ├─ mobile-tabbar.tsx            # <768 bottom tab bar
│  │  └─ user-menu.tsx
│  └─ domain/                         # domain-aware, still presentational
│     ├─ patient-name.tsx             # "Lucía F. · PAT-0001" formatting
│     ├─ appointment-status-badge.tsx # maps status → badge treatment (DESIGN.md §2.4)
│     ├─ appointment-time.tsx         # tabular-nums time formatting
│     ├─ dentist-chip.tsx             # color dot from users.calendarColor
│     ├─ tooth-chip.tsx               # FDI number + status dot
│     └─ medical-alert-banner.tsx     # danger banner (§7.1 rule)
├─ db/                                # existing (schema, index, migrations, scripts)
├─ lib/
│  ├─ i18n.ts                        # ALL Persian UI strings (single source)
│  ├─ session.ts                      # cookie session read/write (role-aware)
│  ├─ password.ts                     # scrypt verify (matches seed.mts format)
│  ├─ format.ts                       # fa-IR dates (Jalali), Persian digits, names
│  ├─ status.ts                       # enums → Persian labels/colors (single source)
│  └─ validation.ts                   # form schemas
└─ DESIGN.md · IMPLEMENTATION.md
```

Rules: `ui/` imports nothing from `domain/`, `app/`, or `db/`. `domain/` may import `ui/`. Pages may import everything. Server Actions live in `app/actions/*` and are the only place `db/` is touched from UI code.

RTL rules for all components: logical utilities only (`ps/pe/ms/me/start/end`), no `left/right`; sidebar right; odontogram never mirrors (anatomical convention); Latin fragments wrapped in the `latin` utility; all copy from `lib/i18n.ts`.

---

## 2. Reusable components — contracts

Listed once; every consumer named in §5 so duplicates never appear.

| Component | Key props | Consumers |
|---|---|---|
| `Button` | `variant: primary\|secondary\|ghost\|danger`, `size`, `asChild` (renders `<Link>`) | Everywhere |
| `Badge` | `variant: neutral\|info\|success\|warning\|danger`, `dot` | Status badges, dentist chips, alerts |
| `Card` | `Card`, `CardHeader`, `CardBody` | Every dashboard card, profile sections |
| `Table` | `Table`, `Row`, `HeadCell`, `Cell` — 56px rows, hairline, hover | Arriving today, history, treatments |
| `Tabs` | URL-driven: `items: {href,label}[]`, uses `usePathname` | Patient profile (4 tabs) |
| `Dialog` | controlled open, `title`, `description`, footer slot | New appointment, New patient, Cancel confirm, tooth panel (mobile) |
| `Toast` | `success\|error`, single-toast queue | All mutations (confirm, check-in, save tooth, create) |
| `EmptyState` | `title`, `description`, `action?` | Schedule (no visits), alerts, tabs |
| `Skeleton` | width/height/lines | All server-rendered lists via Suspense |
| `Avatar` | `name`, `size` | Profile header, user menu, timeline |
| `SearchInput` | debounced, URL `?q=` param | Topbar, patients page |
| `MedicalAlertBanner` | `alertText` | Patient profile header (all tabs), doctor dashboard alerts card |
| `AppointmentStatusBadge` | `status` | Timelines, tables, profile |
| `ToothChip` / `ToothPanel` | `fdi`, `status`, `note` | Chart tab, treatments timeline |
| `DentistChip` | `name`, `color` | Receptionist tables, appointment cards |

Data-fetching convention: server components query Drizzle directly via query helpers in `src/lib/queries/*` (one file per domain); mutations go through server actions → `db/`. No client-side data fetching in MVP.

---

## 3. Page routes

| Route | Screen (DESIGN.md §) | Auth | Role |
|---|---|---|---|
| `/login` | Login | public | — |
| `/dashboard` | Role router → §5 doctor / §6 receptionist | ✓ | both |
| `/appointments` | Calendar/week (§4 nav) | ✓ | both |
| `/appointments/new` | Dialog on current page, not a route | ✓ | receptionist |
| `/patients` | Searchable list | ✓ | both |
| `/patients/new` | Dialog on list page | ✓ | receptionist |
| `/patients/[patientId]` | Profile → Overview tab (§7.2) | ✓ | both |
| `/patients/[patientId]/chart` | Dental chart (§7.3) | ✓ | both |
| `/patients/[patientId]/appointments` | §7.4 | ✓ | both |
| `/patients/[patientId]/treatments` | §7.5 | ✓ | both |

Route conventions: `(auth)` / `(app)` groups share nothing but the root layout; profile sub-tabs are real routes so each is linkable, refreshable, and has its own loading skeleton. `?q=` params drive all search/filter state (no client stores). Middleware (or per-layout check) redirects unauthenticated users to `/login` and keeps a `from` param.

---

## 4. Shared between doctor and receptionist

**Fully shared (identical component, identical behavior):**
- App shell: `sidebar`, `topbar`, `mobile-tabbar`, `user-menu` — role only changes nav items (§4.2 of DESIGN.md).
- All of `components/ui/*` and `components/domain/*` by construction.
- `patients` list + full patient profile (all 4 tabs). A receptionist checking "which tooth did the doctor fill?" and the doctor charting use the same pages.
- `appointments` calendar page.
- Login, loading skeletons, empty states, toasts.

**Shared component, role-conditioned content (one file, props/branches):**
- `/dashboard/page.tsx` — the *only* route that differs per role; it renders `doctor-dashboard.tsx` or `receptionist-dashboard.tsx` based on session role.
- `MedicalAlertBanner` — same component; receptionist sees the plain alert text, doctor additionally sees the "open chart" link.
- Tooth panel — status picker enabled for doctors; read-only status + note-view for receptionists.

**Role-gated (hidden or blocked by role):**
- `New appointment` primary action + dialog: receptionist only (doctor sees ghost "Book" inside the profile header only if we allow it later — MVP: no).
- Mutations on appointments (confirm / check-in / cancel / no-show): receptionist from dashboards and profile; doctor completes visits via treatment flow on the chart tab.
- New patient dialog: receptionist only.
- Enforcement is server-side in the actions (session role check), never only in the UI.

---

## 5. Implementation order

Sequenced so every step ends in a visible, runnable state (screenshots checkable against DESIGN.md). Parentheses = step depends on it.

**Phase 0 — Tokens, fonts & Persian RTL foundations**
1. `globals.css`: all §2–3 tokens as Tailwind 4 `@theme` (colors, radii, shadows, fonts), RTL base styles, focus rings, `nums` (Persian tabular digits) and `latin` (bidi-isolate) utilities. ✅ done
2. Vazirmatn TTFs self-hosted in `src/fonts/` + `layout.tsx`: `lang="fa" dir="rtl"`, Vazirmatn (local) + Markazi Text (Google). ✅ done
3. `lib/i18n.ts` (Persian strings), `lib/format.ts` (fa-IR/Jalali formatters), `lib/status.ts` (Persian labels). ✅ done
4. `lib/format.ts`, `lib/status.ts` original Latin versions superseded by the Persian editions above.

**Phase 1 — UI primitives** (no data yet; a private `/dev-kit` route can render them for review, deleted after sign-off)
4. `button`, `badge`, `card`, `avatar`, `skeleton`.
5. `input`, `label`, `textarea`, `select`, `field-error`, `search-input`.
6. `table`, `tabs`, `empty-state`.
7. `dialog`, `toast`/`toaster`.

**Phase 2 — Auth & shell**
8. `lib/password.ts` (verify against seeded scrypt hashes) + `lib/session.ts` (signed cookie, role) + `actions/auth.ts` + login page + logout route + middleware guard. Exit: can log in as both demo users. ✅ done — logins for both roles, logout, protected-route bounce with `?from=` return, invalid-cookie handling (no redirect loop; login page owns /login), `lastLoginAt` stamp.
9. `components/layout/*`: `sidebar` (responsive: full → rail → drawer), `topbar`, `mobile-tabbar`, `(app)/layout.tsx`, redirect `/` → `/dashboard`. Exit: shell responsive at 3 breakpoints with real nav. ✅ done — verified via CDP probes at 1440/900/375 (sidebar flush to end edge in RTL, rail 768–1279, drawer + bottom tab bar <768).

**Phase 3 — Domain components + receptionist dashboard** (highest readability value first)
10. `domain/`: `appointment-status-badge`, `appointment-time`, `patient-name`, `dentist-chip`, `medical-alert-banner`. ✅ implemented.
11. Query helpers for today's appointments + pending confirmations. ✅ implemented with Tehran-local day boundaries, active-arrival filtering, nested patient/dentist results, and check-in audit events.
12. `arriving-today-table` (+ row actions: confirm / check-in / rebook via `actions/appointments.ts`), `needs-confirmation-card`, quick actions block, `receptionist-dashboard.tsx`, dashboard role router. ✅ implemented; build/typecheck/lint and role-aware SSR probe pass. Interactive browser QA remains pending because the configured CDP probe timed out and no browser surface was available.

Phase 3 checkpoint: the receptionist dashboard, booking/rescheduling dialog, appointment actions and audit trail are implemented. Six unit tests pass. No schema migration was needed. The user reviewed the environment and approved moving on; detailed browser QA of appointment actions remains a follow-up verification item.

**Phase 4 — Doctor dashboard**
13. `schedule-timeline` (current-appointment highlight, patient-file link), `alerts-card`, recent treatments card, `doctor-dashboard.tsx`. ✅ implemented with doctor-scoped queries and Persian/RTL UI. SMS delivery through n8n is a product requirement; no n8n webhook is configured yet.

**Phase 5 — Patients**
14. `/patients` list + search (`?q=`), `new-patient-dialog` + `actions/patients.ts` (auto `PAT-XXXX` code). ✅ implemented; patient creation is receptionist-only and audited.
15. Profile `layout.tsx`: header, persistent `medical-alert-banner`, URL-driven `tabs`. ✅ implemented; future tab routes remain clear placeholders until Phases 6–7.
16. Overview tab: contact/notes/latest-visits cards + inline note edit. ✅ implemented; detailed medical history was removed from the MVP view per user direction, while safety alerts remain visible; note updates are staff-only and audited.

Phase 5 checkpoint: patient list/search, receptionist patient creation, persistent medical alert, and staff patient overview are implemented with no schema changes. Patient self-service login/portal remains a later requirement; current patient rows do not have credentials or a patient role.

**Phase 6 — Dental chart (most complex)**
17. `odontogram` (anatomical SVG arches, §2.5 legend with counts). ✅ implemented; all 32 permanent teeth are individually drawn and selected, missing rows display as healthy, and Universal numbering follows anatomical arch order (patient's right appears on screen-left) while mapping to stored FDI numbers centrally.
18. `tooth-panel` (status picker + note + last treatment; side panel desktop / bottom sheet mobile) + `actions/chart.ts` upsert. ✅ doctors and receptionists can edit with server-side role checks, FDI validation, audit logging, and no schema changes; read-only mode remains available for patient-facing use.

Phase 6 checkpoint: doctors and receptionists can update tooth status and notes, and the chart presents anatomically recognizable arches with patient-facing numbering. The doctor dashboard's treatment link opens the patient's chart. Patient portal authentication and a patient-specific route are still a separate, unimplemented requirement; this chart task does not change auth.

**Phase 7 — Profile tabs, calendar, polish**
19. Appointments tab (upcoming cards + history table + cancel confirm dialog) and treatments activity feed. ✅ implemented for staff; cancellation is receptionist-only through the existing audited server action, and treatment notes remain visible to staff.
20. `/appointments` calendar view (week grid). ✅ implemented for staff: Saturday–Friday Tehran weeks, doctor-scoped schedule, receptionist all-dentist view/filter, responsive day columns, and patient-profile links. Free-slot display awaits clinic-hours/availability rules; patient calendar awaits patient authentication.
21. Loading skeletons + Suspense on app/auth routes, empty states with real copy, toasts on current mutations, skip link and reduced-motion support added. Final focus/contrast/touch-target and responsive QA, plus review of route coverage, remain before Phase 7 sign-off; `/dev-kit` removed.

**Phase 8 — Patient portal and shared availability**

22. Doctor-defined weekly hours, 10:00 default start, 90-minute default slots, recurring/date-specific absences, and one shared availability engine for staff and patients. Staff booking and patient self-booking accept only exact available slots; patient identity comes from the signed patient session.
23. Separate patient login/session and portal routes for own appointments, own calendar, and a read-only privacy-filtered odontogram. Other patients appear only as anonymous busy times; no names, IDs, treatment notes, or reasons are included.
24. Staff-issued activation links and doctor-triggered treatment-completion links are opaque, single-use, 24-hour tokens. Raw token stays in URL fragment and is removed before redemption. SMS integration calls n8n only; no email fallback. Browser QA accepted by the user. Live SMS/n8n configuration is intentionally deferred and sending remains disabled until configured.

**Phase 9 — Three-role interactive voice assistant (local implementation; deployment acceptance pending)**

Security remediation checkpoint (2026-10-06): protected staff/patient reads authenticate at the data boundary; staff sessions now have persisted expiry/revocation; auth and external-provider admission are database-limited. Booking capacity uses the same transaction connection; assistant confirmations revalidate locked state and consume/mutate/audit in a serializable transaction; UI/assistant appointment mutations share state rules. Voice unmount/cancellation releases resources. The verified Phase 9 baseline is merged into main. See `docs/SECURITY_REMEDIATION_REPORT.md` for regression evidence and remaining staging/provider requirements. This does not approve production or real-patient use.

25. A shared Persian RTL assistant is implemented for doctor, receptionist, and patient. Server-side role allowlists, patient-session binding, audited typed reads, proposed writes with one-time actor/action/payload-bound confirmation, OpenAI Responses API text/tool adapter, Azure Speech `fa-IR` STT/TTS routes, and explicit browser microphone/playback controls are included. Provider credentials are server-only environment settings; absent settings fail closed. Synthetic tests pass. Real provider configuration, migration on the target DB, and desktop/mobile browser acceptance remain pending for VPS review. See [`docs/specs/phase-9-three-role-voice-assistant.md`](docs/specs/phase-9-three-role-voice-assistant.md) and [`docs/research/phase-9-provider-evaluation.md`](docs/research/phase-9-provider-evaluation.md). SMS/n8n remains unchanged and disabled.

Each phase = one reviewable PR-sized chunk; no phase starts before the previous one typechecks and builds.

### 5.1 Approved decision — appointment actions (Phase 3)

- **Confirm / Check-in:** direct server-action buttons, success toast, no confirm dialog.
- **Rebook:** opens a dialog (prefilled booking flow for a new slot).
- **Cancel / No-show:** require a confirmation dialog stating the consequence.

---

## 6. Risks / decisions to keep in view

- **Sessions before anything else** — dashboards depend on role; login is step 8, not an afterthought.
- **Server actions over API routes** for all mutations (Next 16 idiom; keeps `db/` access in one layer).
- **Calendar view is the cut line**: if Phase 7 pressure appears, `/appointments` week grid ships after the profile tabs without breaking anything else.
- **Tooth panel state**: local client state + optimistic status change, persisted on save — avoids a state library in MVP.

## 7. Product requirements for later phases

- **Persian/Iranian sample data:** use plausible Iranian names for seeded/demo patients and staff. Do not rename real user-entered records as part of localization.
- **Patient access:** add a patient-facing account and portal alongside doctor and receptionist access. A patient may see only their own appointment details; other patients' calendars must reveal availability (free/reserved) only, with no names, identifiers, reasons, or other personal details.
- **Role-specific calendars:** provide a calendar for doctors (their schedule and free slots), receptionists (clinic-wide appointment management), and patients (their own appointments and free/reserved slots). All views must use the same availability rules to prevent double booking; patient views must never expose another patient's identity or appointment details.
- **Role-specific AI assistants:** Phase 9 local implementation and permission boundaries are documented in `docs/specs/phase-9-three-role-voice-assistant.md`; VPS service setup and browser acceptance remain outstanding.
- **Medical alert notifications:** deliver medical alerts by SMS through n8n. Before wiring delivery, define the trigger, recipient, message payload, webhook secret/configuration, and delivery/retry behavior. No n8n integration or SMS provider is configured in the current codebase.
