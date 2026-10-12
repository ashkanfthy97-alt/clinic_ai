# ClinicAI — UI/UX Design Plan

**Product feel:** a private, high-end dental clinic running on quiet, precise software.
**Keywords:** calm · airy · precise · trustworthy · unhurried.

> **RTL/Persian edition.** The product language is Persian (fa), direction RTL,
> designed for Iranian dental clinics. See §3.2 for the Persian type system and
> §4.6 for RTL layout rules. Code identifiers stay English; every user-facing
> string is Persian (single source: `src/lib/i18n.ts`).

This document is the design contract for implementation. No code — decisions only.

---

## 1. Design principles

1. **Whitespace is the luxury.** Expensive products don't shout. Generous margins, few borders, no decorative clutter.
2. **One clear primary task per view.** Give the main task the strongest visual treatment. Repeat the same action in a separate page section only when it helps the user continue; keep alternatives quieter.
3. **Data over decoration.** Tables and timelines dominate dashboards. Charts and ornaments only where they answer a question.
4. **Readability at desk distance.** The receptionist glances at the screen mid-phone-call. Body text ≥ 15px, high contrast, tabular numerals for times, 44px touch targets.
5. **Safety information is never buried.** Medical alerts are persistent banners, not list rows.
6. **Responsive by reflow, not by shrinking.** 3 breakpoints reorganize content; nothing scales down into illegibility.

---

## 2. Color palette

### 2.1 Foundation (warm neutrals — "porcelain", not hospital white)

| Token | Hex | Usage |
|---|---|---|
| `bg-app` | `#FAF9F7` | App background (warm ivory) — Tailwind: `bg-app`, `text-ink`, `bg-sunken`, `border-hairline` |
| `surface` | `#FFFFFF` | Cards, panels, modals |
| `surface-sunken` | `#F3F1EE` | Table headers, hover wells |
| `ink` | `#1A2B32` | Primary text (deep petrol — softer than black, clinical) |
| `ink-muted` | `#5C6B72` | Secondary text, labels (5.6:1 on white ✓) |
| `ink-faint` | `#8A969C` | Placeholders, timestamps only |
| `hairline` | `#E7E4DF` | Borders, dividers (1px) |

### 2.2 Brand

| Token | Hex | Usage |
|---|---|---|
| `primary` | `#0E5C63` | "Surgical teal" — buttons, active nav, links, focus rings (7:1 on white ✓) |
| `primary-hover` | `#0A464B` | Button hover |
| `primary-tint` | `#E4F1F0` | Selected rows, active nav pill bg, info badges |
| `accent-brass` | `#B08D57` | **Decorative only** (logo mark, section ornaments, login headline underline). Never body text or large fills — fails contrast on white. |

Brass = the "luxury" note. It appears in small doses: the logotype, a 2px rule above the dashboard greeting, the divider on the login card. If it's everywhere, it's cheap.

### 2.3 Semantic

| Token | Hex (text) | Tint (bg) | Usage |
|---|---|---|---|
| `danger` | `#B3372E` | `#FBEAE8` | Medical alerts, destructive actions, no-show |
| `warning` | `#8A4B08` | `#FCF2E2` | Pending confirmation, planned treatment |
| `success` | `#1F7A4D` | `#E7F4EC` | Completed, confirmed, active patient |
| `info` | primary teal + tint | | Neutral notices |

### 2.4 Appointment status badges

Label + dot, never color-only. Dot 8px, badge = tint bg + semantic text color.

| Status | Treatment |
|---|---|
| `scheduled` | Neutral: sunken bg, ink-muted text, slate dot |
| `confirmed` | Success tint |
| `completed` | Success tint, check icon |
| `cancelled` | Neutral, strikethrough-adjacent styling, minus icon |
| `no_show` | Danger tint |

### 2.5 Odontogram clinical palette (7 tooth states)

Distinct hues **plus** icon/shape, so color-blind users and B/W printouts still work:

| State | Fill | Marker |
|---|---|---|
| `healthy` | White | Hairline border only |
| `caries` | `#D96459` coral | Solid fill |
| `filled` | `#4A7FA5` steel blue | Solid fill |
| `crown` | `#B08D57` brass | Solid fill + inner ring (crown = gold, ties to accent) |
| `missing` | Transparent | Dashed border, tooth number ghosted |
| `implant` | `#0E5C63` primary teal | Solid fill + screw glyph |
| `planned_treatment` | Transparent | Solid `#D9A441` amber border |

### 2.6 Dark mode

Out of MVP scope. All tokens above are already semantic (roles, not raw colors), so a dark theme is a later token swap, not a redesign.

### 2.7 Fonts (RTL/Persian edition)

- **UI: Vazirmatn** (400/500/600/700, self-hosted TTFs in `src/fonts/`, loaded via `next/font/local`). It is used for all functional Persian and Latin UI text.
- **Display: Markazi Text** (400–600, loaded via `next/font/google` with Arabic and Latin subsets). It is reserved for a small number of display headlines.
- No separate mono font is configured. Use the UI font with tabular numerals for times and codes unless a future, documented need justifies another font.

---

## 3. Typography

**Two voices, one job each:**

| Role | Font | Usage |
|---|---|---|
| UI / everything functional | **Vazirmatn** (self-hosted, via `next/font/local`) | Navigation, body, tables, forms, and data in Persian and Latin |
| Display (brand moments) | **Markazi Text** (Arabic/Latin subsets via `next/font/google`) | A limited number of Persian display headlines |

The implementation in `src/app/layout.tsx` and the font tokens in `src/app/globals.css` are authoritative. Do not introduce another type family without updating this contract and checking Persian glyph coverage.

### 3.1 Scale

| Token | Size/Line | Weight | Usage |
|---|---|---|---|
| `display` | 32/46 | 400 (serif) | Greeting, login |
| `h1` | 28/39 | 700 | Page titles |
| `h2` | 21/31 | 700 | Section titles |
| `h3` | 17/27 | 600 | Card titles |
| `body-lg` | 17/29 | 400 | Appointment times, table primary cells (receptionist views) |
| `body` | 15/25 | 400 | Default body, tables |
| `body-sm` | 13.5/21 | 400/500 | Labels, meta, timestamps |
| `mono-num` | inherit | 500 | `tabular-nums` — times, patient codes, FDI numbers |

Weights used: 400 / 500 / 600 / 700. No bold in body text — hierarchy comes from size and color, not shouting.

### 3.2 Persian type system (RTL edition)

| Role | Font | Why |
|---|---|---|
| UI / everything functional | **Vazirmatn** (four self-hosted weights, `next/font/local`) | Persian and Latin UI text, including codes and email addresses |
| Display (brand moments) | **Markazi Text** (`next/font/google`, Arabic and Latin subsets) | Selected Persian greeting, login, or empty-state headlines |

- Line-height is more generous than the Latin scale (body 1.7) — Persian ascenders/descenders and diacritics need room; cramped Persian reads as broken.
- Numerals: Persian digits (۰۱۲۳…) everywhere via `Intl` fa-IR formatting; times/codes use the `nums` utility (tabular). FDI tooth numbers stay Latin (clinical convention).
- Latin fragments (emails, `PAT-0001`, URLs) are bidi-isolated with the `latin` utility so they never scramble RTL sentences.
- Font sizes run slightly larger than the Latin scale at equal tokens — Persian script runs visually smaller at the same px.

---

## 4. Layout structure

### 4.1 App shell (desktop)

```
┌──────────┬──────────────────────────────────────────────┐
│          │  topbar 64px: ⌘K search · role badge · user  │
│ sidebar  ├──────────────────────────────────────────────┤
│ 256px    │                                              │
│          │   content · max-w 1440 · pad 32              │
│          │                                              │
└──────────┴──────────────────────────────────────────────┘
```

- **Sidebar:** logotype (brass tooth mark + "ClinicAI"), nav grouped: *Daily* (Dashboard, Appointments), *Records* (Patients). Bottom: user chip (avatar, name, role).
- **Topbar:** global search (patient by name or `PAT-` code) as the hero element, centered; right: notification dot (today's alerts) + user menu.
- **Cards:** radius 14, `hairline` border, shadow `0 1px 2px rgba(26,43,50,.04), 0 8px 24px rgba(26,43,50,.04)`. Float, don't shout.
- **Grid:** 8pt spacing scale (4/8/12/16/24/32/48). Section vertical rhythm: 24px inside cards, 32px between sections.

### 4.2 Navigation by role

| Item | Doctor | Receptionist |
|---|---|---|
| Dashboard | ✓ | ✓ |
| Appointments (calendar) | ✓ | ✓ |
| Patients | ✓ | ✓ |
| New appointment (primary button, topbar) | — | ✓ |

Role is chosen at login; the shell hides what a role can't use. No role switcher in MVP.

### 4.3 Responsive behavior

| Breakpoint | Shell | Content |
|---|---|---|
| ≥1280 | Full sidebar | Multi-column dashboards |
| 768–1279 | Icon rail 72px (tooltips) | Columns stack 8→4→single |
| <768 | Off-canvas drawer + **bottom tab bar** (Dashboard · Calendar · Patients · +) | Single column, tables become cards |

### 4.4 Motion & feedback

- 150–200ms ease-out; opacity + 4px translate. No bounces, no parallax.
- Loading: skeleton cards matching final layout (never spinners).
- Destructive/safety actions (cancel appointment, mark no-show, delete): confirm modal with consequence spelled out.
- Toasts bottom-right, 4s, single at a time.

### 4.5 Accessibility baseline

- WCAG AA: all body text ≥ 4.5:1 (verified in §2).
- Status never color-only: badge = dot + label; tooth = fill + marker shape.
- Focus: 2px `primary` ring, 2px offset, on all interactives.
- Touch targets ≥ 44px; tables keep 56px row height.

### 4.6 RTL layout rules (mandatory)

- `<html lang="fa" dir="rtl">`; components never hardcode `left`/`right` — use logical properties (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`) or Tailwind's default logical utilities.
- **Sidebar sits on the right**, content flows right→left; timeline time-rail is on the start (right) side.
- Icons keep semantic direction: arrows that imply forward motion (e.g. "Start treatment →") mirror; playback/undo glyphs don't.
- The odontogram is an anatomical diagram — it must NOT mirror. Patient's right stays rendered on the viewer's left (standard chart convention), quadrant labels in Persian.
- Persian digits + Jalali (Solar Hijri) dates everywhere user-facing (`Intl` fa-IR + `calendar: "persian"`).
- Latin fragments isolated (`latin` utility) so emails/codes never scramble sentences.

---

## 5. Screen: Doctor dashboard

**Job to be done:** *"Who's in the chair, who's next, who's risky?"* — answered in 3 seconds.

```
┌───────────────────────────────────────────────────────────────┐
│  پیام خوش‌آمدگویی پزشک               ← Markazi Text display    │
│  Tuesday, 30 September · 6 appointments today                 │
│                                                               │
│  ┌ Today ────────────────────────────┐ ┌ Alerts ────────────┐ │
│  │ 09:00 ● Lucía Fernández  PAT-0001 │ │ ⚠ Lucía F.         │ │
│  │        Routine check-up           │ │   Penicillin       │ │
│  │ 10:30 ○ Carlos Mendoza   PAT-0002 │ │ ⚠ Carlos M.        │ │
│  │        Filling follow-up          │ │   Diabetic         │ │
│  │  …                                │ │                    │ │
│  │                                   │ ├ Recent treatments ─┤ │
│  │                                   │ │ 17 Sep · Carlos M. │ │
│  └───────────────────────────────────┘ │ Composite filling  │ │
│                                        │ …                  │ │
│                                        └────────────────────┘ │
└───────────────────────────────────────────────────────────────┘
```

- **Greeting block:** serif display + date line. The one "luxury" moment per session. Right side: inline patient search.
- **Schedule timeline (8/12 cols):** vertical time rail. Each row: time (`body-lg`, tabular), patient name + code, reason, status badge. The **current** appointment is highlighted with `primary-tint` wash + "In chair" badge and a **Start treatment →** ghost action linking to the patient's chart. Rows are 64px, whole row clickable → patient profile.
- **Alerts card (4/12):** medical alerts for today's patients only — danger tint, name + alert text, tap → profile. Empty state: "No alerts today." (calm is a feature).
- **Recent treatments (4/12):** last 5 rows app-wide: date, patient, procedure.
- **No KPI stat row.** Numbers the doctor can't act on (total patients ever) are noise. The schedule *is* the dashboard.
- **Mobile:** timeline first; alerts become a collapsible banner pinned under the topbar; treatments move below.

---

## 6. Screen: Receptionist dashboard

**Job to be done:** *"Run the front desk"* — arrivals, confirmations, fast booking. This is the **readability-critical** screen: viewed while talking on the phone.

```
┌───────────────────────────────────────────────────────────────┐
│  Front desk · Tuesday 30 September      [ + New appointment ] │
│                                                               │
│  ┌ Arriving today ───────────────────────────────────────────┐│
│  │ 09:00  Lucía Fernández   PAT-0001  Dr. Reyes   ● scheduled││
│  │        [ Check in ]                                       ││
│  │ 10:30  Carlos Mendoza    PAT-0002  Dr. Reyes   ● confirmed││
│  │ 12:00  Javier Ortega     PAT-0006  Dr. Reyes   ● no_show  ││
│  └───────────────────────────────────────────────────────────┘│
│                                                               │
│  ┌ Needs confirmation ──────┐  ┌ Quick actions ──────────────┐ │
│  │ Sofía N. · Thu 16:00     │  │ + New patient               │ │
│  │   [ Confirm ] [ Call ]   │  │ + New appointment           │ │
│  │ Diego T. · Fri 17:30     │  │ 🔍 Find patient             │ │
│  └──────────────────────────┘  └─────────────────────────────┘ │
└───────────────────────────────────────────────────────────────┘
```

- **Headline row:** date + the screen's single primary button **[+ New appointment]**.
- **Arriving today (full width):** the biggest table in the product — 64–72px rows, times at `body-lg` semibold, patient name + code, dentist chip, status badge, and the **one next action per row as a real button**: `scheduled → Confirm`, `confirmed → Check in`, `no_show/cancelled → Rebook`. No hover-revealed actions; everything visible (desk touchscreen, morning rush).
- **Needs confirmation:** upcoming `scheduled` appointments with `Confirm` and a tel: `Call` link (patient phone one tap away).
- **Quick actions:** three quiet rows — the escape hatches when the phone rings.
- **Deliberately absent:** revenue, stats, past history. The receptionist's gaze budget goes to today.
- **Mobile:** day list becomes cards with full-width action buttons; the "+" tab opens booking.

---

## 7. Screen: Patient profile

**Job to be done:** everything about one person, without a haystack. Tabbed — one context per view.

### 7.1 Header (persistent across tabs)

```
┌───────────────────────────────────────────────────────────────┐
│ (LF)  Lucía Fernández          PAT-0001   ● Active            │
│       38 y · Female · +34 611 234 567 · lucia@…example.com    │
│                              [ Book appointment ]  [ Edit ]   │
├───────────────────────────────────────────────────────────────┤
│ ⚠ Penicillin allergy — avoid beta-lactam antibiotics          │
├───────────────────────────────────────────────────────────────┤
│  Overview   Dental chart   Appointments   Treatments          │
└───────────────────────────────────────────────────────────────┘
```

- Initials avatar on `primary-tint`; name `h1`; code + age in muted; phone is a `tel:` link.
- **Medical alert banner** sits *below the header, above the tabs, on every tab* — danger tint, icon, full alert text. This is the safety-critical rule of the product.
- Tabs: underline style, `primary`; on mobile, horizontally scrollable.

### 7.2 Overview tab

Two columns (stack on mobile):

- **Left:** Personal & contact card (address, email, emergency contact name + phone as `tel:` link, status); Notes card (free text, editable inline).
- **Right:** Latest visits card (last 3 appointments, compact). Detailed medical history is omitted from the MVP overview; the safety-critical alert remains in the persistent banner.

### 7.3 Dental chart tab (odontogram)

- **Anatomical SVG arches:** 16 individually shaped upper teeth and 16 lower teeth, separated by a clear bite line. Keep the clinical convention that the patient's right appears on the viewer's left; do not mirror the chart through RTL.
- Show the Universal patient-facing numbers **1–32** in anatomical order. Persist and query using the existing FDI numbers (`11–48`) through one centralized number-to-FDI mapping; never display FDI numbers as chart labels.
- Use distinct vector silhouettes for incisors, canines, premolars, and molars. Each tooth itself is a keyboard-accessible, touch-sized button with a clear selected, hover, and focus state.
- Adapt the §2.5 status palette to the tooth illustrations with both color and a status mark; retain the live-count legend above the chart.
- On tooth selection, show the visible 1–32 number, status picker (7 states), note, last treatment referencing the stored FDI tooth, and save action. Doctors and receptionists may edit; other authorized viewers are read-only.
- Keep both arches usable on narrow screens through controlled horizontal scrolling; do not turn teeth back into boxes or cards.

### 7.4 Appointments tab

- **Upcoming** first: 2–3 appointment cards (date block, time, dentist chip, reason, status, Cancel action with confirm modal).
- **History table** below: date · dentist · reason · status badge · (cancellation reason as tooltip/expand). 56px rows, `body` size.

### 7.5 Treatments tab

- Vertical timeline, newest first: date rail · procedure (`h3`-weight) · tooth chip (e.g. "FDI 17", "Whole mouth") · dentist · notes paragraph. This is the clinical story of the patient; it should read like a chart, not a grid.

---

## 8. Component inventory (shared vocabulary)

| Component | Notes |
|---|---|
| Buttons | `primary` (teal fill, one per view) · `secondary` (hairline outline) · `ghost` (text) · `danger` (confirm-stated) · heights 40/44/48 |
| Badges | Dot + label + tint; 5 appointment states, 2 patient states |
| Cards | The only container. Radius 14, hairline, soft shadow |
| Tables | No zebra; 1px row hairlines; row hover `surface-sunken`; 56px rows |
| Forms | Top-aligned labels (`body-sm` medium); inputs 48px, radius 10; validation text in `danger` under field |
| Modals | Booking/cancel flows; max-w 560; title + one paragraph of context |
| Toasts | Bottom-right, 4s, action link optional |
| Empty states | Serif headline + one sentence + one action ("No appointments today — book the first one") |
| Skeletons | Layout-shaped, shimmer-free (opacity pulse) |
| Tooth chip | FDI number + status color dot, reusable in treatments/timeline |
| Avatar | Initials on tint, role-colored ring for staff |

---

## 9. Out of scope for MVP (parked)

Dark mode · multi-dentist calendar views · billing/invoicing · audit-log UI · settings pages · notification center · SMS/email templates.

---

*Implementation order when this plan is approved: tokens in `globals.css` → app shell (sidebar/topbar/responsive) → receptionist dashboard → doctor dashboard → patient profile (overview → chart → tabs).*
