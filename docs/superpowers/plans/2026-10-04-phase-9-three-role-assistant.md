# ClinicAI Three-role Persian Voice Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a Persian-first text and voice assistant for doctors, receptionists, and patients, with server-enforced role permissions, audited typed tools, and explicit confirmation before consequential writes.

**Architecture:** Keep conversation and speech providers behind replaceable interfaces. The server authenticates every request, exposes only typed role-approved application tools, applies existing deterministic appointment and dental-chart rules, and records tool reads and writes without persisting conversation content. The owner approved OpenAI Responses and Azure Speech `fa-IR` for implementation, staging, and synthetic data. A separate production/privacy gate must pass before real patient or clinical data may reach either provider.

**Tech Stack:** Next.js 16.3.6 App Router, React 19, TypeScript, Drizzle ORM, PostgreSQL, existing signed staff/patient sessions, existing Node test runner, Persian RTL UI.

**Spec:** `docs/specs/phase-9-three-role-voice-assistant.md`

## Global Constraints

- All user-facing copy is Persian and RTL; support desktop and mobile.
- The model never receives SQL, a Drizzle client, credentials, password hashes, session secrets, signing keys, or raw access tokens.
- Doctor and receptionist assistant tools can read and propose changes across all active clinic operational and clinical records; the receptionist policy applies to the assistant only and does not broaden existing UI permissions.
- The patient assistant may only report the authenticated patient's recorded treatment progress, explain that patient's dental chart, and find/book that patient's appointment after showing the slot and obtaining confirmation.
- Every tool enforces current server-side session, role, input validation, and clinic scope. This repository currently represents one clinic and has no clinic/tenant key; do not enable multi-clinic operation without a tenant-scoping schema and query review.
- Every assistant data read and mutation is audited with actor, role, tool/action, target, time, and outcome; audit records must not contain prompts, raw audio, full clinical values, or secrets.
- Writes proposed by the model are untrusted. Consequential changes require a user-visible exact preview and a separate explicit confirmation bound to that actor, action, and payload.
- Do not persist raw voice, transcripts, or conversation history by default. Keep SMS/n8n disabled and unchanged.
- OpenAI Responses API is approved for implementation, local development, staging, and synthetic-data testing; Azure Speech with Persian `fa-IR` is approved for STT/TTS for the same scope. This approval does not authorize sending real patient or clinical data to either provider. A separate production/privacy gate is required before real-patient use.
- Before editing Next.js application code, read the relevant Next 16.3.6 guides in `node_modules/next/dist/docs/` from the repository copy.

## Review Focus

1. Cross-patient access: every patient tool derives patient identity from the verified patient session, ignoring or rejecting client/model-supplied patient IDs.
2. Confirmation replay or substitution: expired, consumed, wrong-actor, wrong-role, or altered-payload confirmations never execute a write.
3. Provider timeout/retry: a retry cannot duplicate an appointment or clinical mutation, and the UI never reports success before durable completion.
4. Sensitive-data leakage: prompts, audio, transcripts, password hashes, secrets, and full clinical result values are absent from logs and provider requests unless a specific authorized tool result is needed for the current turn.
5. Invalid or stale records: inactive/soft-deleted patients and stale appointment slots are rejected or omitted according to the existing domain rules.

---

### Task 1: Document provider evaluation and record the owner-approved selection

**Files:**
- Create: `docs/research/phase-9-provider-evaluation.md`

**Interfaces:**
- Produces: a dated comparison for conversation model, speech-to-text, text-to-speech/realtime options, using Persian quality, end-to-end latency, browser/mobile compatibility, privacy/security and PHI handling, and current cost/limits. The owner-approved implementation choice is OpenAI Responses API plus Azure Speech `fa-IR`, limited to synthetic data until the production/privacy gate passes.
- No provider integration or application code is produced by this task.

- [x] **Step 1: Define a short Persian evaluation set**

Include conversational Persian, appointment requests, common dental vocabulary, noisy/mobile speech, interruption, and a safety-boundary question. Use synthetic examples only; no patient data.

- [x] **Step 2: Compare current provider documentation and public pricing**

Use current official technical/security/pricing sources. Mark unknowns explicitly; do not infer a privacy commitment or a Persian capability from marketing alone.

- [x] **Step 3: Record the comparison and recommendation**

Document separate choices for model and speech if needed, the evaluation evidence, risks, cost assumptions, and a provider-neutral fallback. Do not install SDKs or send PHI.

- [x] **Step 4: Record the owner decision and its data-use boundary**

The owner approved OpenAI Responses API for assistant text/reasoning/tool orchestration and Azure Speech `fa-IR` for STT/TTS for implementation, local development, staging, and synthetic-data tests. This is not approval to process real patient data. Before any real patient or clinical data reaches an external provider, verify region and eligibility, contractual health-data terms, processing location, retention/logging, account configuration, budget controls, and applicable privacy requirements.

---

### Task 2: Add assistant actor and role-policy primitives

**Files:**
- Create: `src/lib/assistant/policy.ts`
- Create: `tests/assistant-policy.test.mjs`
- Modify: `src/lib/patient-session.ts` (include the internal patient-account identifier needed to audit patient actions; never expose it in UI payloads)

**Interfaces:**
- `type AssistantRole = UserRole | "patient"`
- `type AssistantActor = { kind: "staff"; userId: number; role: "doctor" | "receptionist" } | { kind: "patient"; patientId: number; patientAccountId: number }`
- `type AssistantToolName = "staff.getDailyReport" | "staff.searchPatients" | "staff.getPatientRecord" | "staff.getDentalChart" | "staff.getTreatmentProgress" | "staff.getSchedule" | "staff.findAvailableSlots" | "staff.updatePatientProfile" | "staff.updateMedicalHistory" | "staff.updatePatientNote" | "staff.updateDentalChart" | "staff.createTreatment" | "staff.updateTreatment" | "staff.completeTreatment" | "staff.createAppointment" | "staff.updateAppointment" | "staff.cancelAppointment" | "staff.updateDoctorAvailability" | "patient.getTreatmentProgress" | "patient.getDentalChart" | "patient.findAvailableSlots" | "patient.bookAppointment"`
- `getAssistantToolsForRole(role: AssistantRole): readonly AssistantToolName[]`
- `isAssistantToolAllowed(role: AssistantRole, tool: AssistantToolName): boolean`
- `type AssistantWriteToolName = Extract<AssistantToolName, "staff.updatePatientProfile" | "staff.updateMedicalHistory" | "staff.updatePatientNote" | "staff.updateDentalChart" | "staff.createTreatment" | "staff.updateTreatment" | "staff.completeTreatment" | "staff.createAppointment" | "staff.updateAppointment" | "staff.cancelAppointment" | "staff.updateDoctorAvailability" | "patient.bookAppointment">`

- [x] **Step 1: Write failing policy tests**

Pin the exact three patient services; pin staff access to the operational/clinical read and proposed-write tools; prove patient role has no staff tool and unknown role/tool values deny by default.

- [x] **Step 2: Run the focused test file**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-policy.test.mjs`

Expected: FAIL because the policy module is not implemented.

- [x] **Step 3: Implement the allowlist in `src/lib/assistant/policy.ts`**

Use an explicit tool-name union and exhaustive role mapping. Do not infer permissions from prompts or UI state.

- [x] **Step 4: Extend the verified patient actor context**

Select `patientAccounts.id` in `getPatientSession` and return it only in the server-side session type. Keep `patientId` sourced from the database/session as today.

- [x] **Step 5: Run the focused policy and patient-auth tests**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-policy.test.mjs tests/patient-auth.test.mjs`

Expected: PASS; no patient-account identifier is rendered to the browser.

---

### Task 3: Implement typed read tools and audit assistant reads

**Files:**
- Create: `src/lib/assistant/tools/types.ts`
- Create: `src/lib/assistant/tools/reads.ts`
- Create: `src/lib/assistant/audit.ts`
- Create: `tests/assistant-read-tools.test.mjs`
- Reuse: `src/lib/queries/appointments.ts`, `src/lib/queries/patients.ts`, `src/lib/queries/patient-portal.ts`, `src/lib/queries/availability.ts`, `src/db/schema.ts`

**Interfaces:**
- `type AssistantToolContext = { actor: AssistantActor }`
- `type AssistantToolResult<T> = { ok: true; data: T } | { ok: false; code: "unauthorized" | "forbidden" | "invalid_input" | "not_found" | "unavailable" }`
- Read operations: `getDailyReport`, `searchPatients`, `getPatientRecord` (including contact details, notes, alerts, and medical history), `getDentalChart`, `getTreatmentProgress`, `getSchedule` (including staff schedules/absences), and `findAvailableSlots`.
- Staff profile/schedule reads exclude password hashes, credentials, secrets, and signing material; both staff roles receive the same active-clinic operational/clinical read scope.
- Every operation receives validated typed input plus server-built `AssistantToolContext`; no operation accepts a database handle or trusts actor IDs from model arguments.

- [x] **Step 1: Write failing tests for role denial and patient isolation**

Assert patient reads cannot accept a different patient ID, staff-only record/search tools deny patients, only active/non-deleted records are returned, and serialized outputs omit credentials and password hashes.

- [x] **Step 2: Implement typed tool contracts and validation**

Keep tool names and JSON-safe inputs/outputs explicit. Reject extra/invalid fields; limit search sizes and result counts.

- [x] **Step 3: Implement server-only read operations**

Use existing query/business helpers where available. Staff operations are scoped to the current single-clinic deployment; patient operations always bind to `context.actor.patientId` and expose only the three approved patient services.

- [x] **Step 4: Audit each read without recording returned PHI**

Write an `audit_log` event for each attempted/completed tool read, identifying actor, role, tool, entity/target where applicable, and outcome. Record bounded metadata only; never copy returned values, search text, prompts, or transcripts into `diff`.

- [x] **Step 5: Run focused read and privacy tests**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-read-tools.test.mjs tests/patient-calendar-access.test.mjs tests/patient-record-sections.test.mjs`

Expected: PASS for allowed reads and all isolation/omission cases.

---

### Task 4: Add one-time human confirmation for assistant writes

**Files:**
- Modify: `src/db/schema.ts`
- Create via Drizzle: `src/db/migrations/0003_assistant_action_confirmations.sql` plus the matching journal/snapshot metadata
- Create: `src/lib/assistant/confirmations.ts`
- Create: `tests/assistant-confirmation.test.mjs`

**Interfaces:**
- `createAssistantConfirmation(actor: AssistantActor, role: AssistantRole, tool: AssistantWriteToolName, payload: unknown): Promise<{ confirmationId: string; expiresAt: Date }>`
- `consumeAssistantConfirmation(actor: AssistantActor, confirmationId: string, tool: AssistantWriteToolName, payload: unknown): Promise<boolean>`
- Persist only hashed confirmation secret, actor identity/type, role, tool, payload hash, expiry, consumed time, and timestamps; do not persist proposed clinical values or conversation text.

- [x] **Step 1: Write failing tests for the confirmation lifecycle**

Cover valid approval, altered payload, different actor/role, wrong tool, expired approval, cancellation, and replay. Assert no failed case reaches a mutation.

- [x] **Step 2: Add the minimal confirmation table and migration**

Use a cryptographically random token whose hash is stored. Use a transaction/conditional update to allow at most one consumption.

- [x] **Step 3: Implement proposal binding and atomic consumption**

Hash a canonical validated payload; bind it to actor, role, and tool; enforce short expiry. A model tool call creates only a proposal. Only a distinct authenticated confirmation action can consume it.

- [x] **Step 4: Run focused confirmation tests**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-confirmation.test.mjs`

Expected: PASS including concurrent/replayed consumption behavior.

---

### Task 5: Add audited, confirmed typed write tools

**Files:**
- Create: `src/lib/assistant/tools/writes.ts`
- Create: `tests/assistant-write-tools.test.mjs`
- Reuse or extract shared domain logic from: `src/app/actions/patients.ts`, `src/app/actions/chart.ts`, `src/app/actions/appointments.ts`, `src/app/actions/patient-portal.ts`, `src/app/actions/availability.ts`

**Interfaces:**
- `proposeAssistantWrite(context, tool, input): Promise<AssistantWriteProposal>`
- `confirmAssistantWrite(context, confirmationId, tool, input): Promise<AssistantToolResult<AssistantWriteReceipt>>`
- Initial staff writes: patient profile/contact update, medical-history and note update, dental-chart update, treatment create/update/complete, appointment create/update/cancel, and doctor availability/absence update. Both staff roles can use these assistant tools; existing UI permissions remain unchanged. Patient booking is separate, patient-owned, and requires slot preview plus confirmation.

- [x] **Step 1: Write failing tests for validation, confirmation, and audit**

Prove both staff roles may use the full assistant write set (including sensitive medical-history/chart/treatment edits), patient cannot call staff writes, invalid FDI/status/appointment/schedule values reject, and the same confirmed operation cannot run twice.

- [x] **Step 2: Reuse shared deterministic appointment, chart, and availability rules**

Keep current UI Server Actions as adapters to the same validation/domain services so assistant writes do not duplicate or bypass appointment, patient, or chart rules. Preserve existing role checks for UI calls.

- [x] **Step 3: Implement proposal-only model tools**

Return a human-readable exact before/after preview and a confirmation ID; do not mutate in this step.

- [x] **Step 4: Implement confirmation-bound mutations**

Revalidate session, policy, target existence/status, and domain constraints at execution time; consume the confirmation atomically; perform mutation and write audit record in one database transaction where possible.

- [x] **Step 5: Implement patient booking as a constrained write**

Derive patient ID only from patient actor context; recheck exact availability at confirmation time with existing availability rules; show date, time, and doctor before approval; reject stale slots without booking.

- [x] **Step 6: Run focused write, appointment, chart, and portal tests**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-write-tools.test.mjs tests/assistant-confirmation.test.mjs tests/appointment-rules.test.mjs tests/dental-chart-access.test.mjs tests/patient-calendar-access.test.mjs`

Expected: PASS, including no duplicate booking and no unconfirmed clinical mutation.

---

### Task 6: Add provider-neutral conversation API and orchestrator

**Files:**
- Create: `src/lib/assistant/orchestrator.ts`
- Create: `src/lib/assistant/providers/contracts.ts`
- Create: `src/app/api/assistant/route.ts`
- Create: `tests/assistant-orchestrator.test.mjs`

**Interfaces:**
- `ConversationProvider.streamTurn(input: AssistantTurnInput): AsyncIterable<AssistantTurnEvent>`
- `AssistantTurnInput` contains the minimum current-turn text, role-approved tool descriptors/results, and no raw session, database handle, password data, or unrelated patient records.
- `AssistantTurnEvent` is a bounded union of text delta, typed tool proposal/result, completion, and safe error.

- [x] **Step 1: Write tests with a fake conversation provider**

Assert the orchestrator exposes only role-allowed tools, validates model-requested tool arguments, treats all model calls as untrusted, and returns safe errors on timeout/provider failure.

- [x] **Step 2: Implement the provider contract and orchestrator**

Use an injected fake in tests. Enforce request/response size bounds, bounded timeout/retry, request correlation, and no durable conversation storage.

- [x] **Step 3: Add the authenticated route**

Resolve either the staff session or patient session on the server, build the actor context, reject missing/ambiguous identity, dispatch only through the orchestrator, and never accept role/actor identity from request JSON.

- [x] **Step 4: Run focused orchestration tests**

Run: `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-orchestrator.test.mjs`

Expected: PASS for role-specific tool availability and failure behavior.

---

### Task 7: Build the shared Persian assistant experience

**Files:**
- Create: `src/components/assistant/assistant-launcher.tsx`
- Create: `src/components/assistant/assistant-panel.tsx`
- Create: `src/components/assistant/assistant-confirmation.tsx`
- Create: `src/lib/assistant/panel-state.ts` (pure UI state transitions for unit testing)
- Create: `tests/assistant-panel-state.test.mjs`
- Modify: `src/app/(app)/layout.tsx`
- Modify: `src/app/(patient-portal)/portal/layout.tsx`
- Modify: `src/lib/i18n.ts`

**Interfaces:**
- One shared accessible panel accepts only presentation props; server role/session authority remains in the route and tool layer.
- Confirmation UI renders the exact server-produced proposal and submits a separate user action bound to its confirmation ID.

- [x] **Step 1: Write pure state tests for role-specific UI states**

Cover loading/error/empty states, cancellation, explicit write confirmation, and no patient-identifying data from other records. The repository currently has no React component-test library; defer rendered browser checks to Task 9.

- [x] **Step 2: Implement responsive shared launcher and panel**

Mount in staff and patient shells; distinguish capabilities by server response, not by hiding client controls alone. Keep conversation state in memory and clear it on close/logout.

- [x] **Step 3: Implement explicit confirmation and safe failure states**

Display the full proposed target/fields/values, make cancel the safe default, and require a new user action after expiry or any payload change.

- [x] **Step 4: Add all Persian labels and accessibility semantics**

Use existing design tokens, RTL logical layout, keyboard navigation, focus return, screen-reader labels, and mobile sizing.

- [x] **Step 5: Run lint and assistant panel-state tests**

Run: `npm run lint` and `node --require ./tools/node-userinfo-shim.cjs --import tsx --test tests/assistant-panel-state.test.mjs`.

Expected: PASS with no untranslated user-facing copy or role-derived authorization in client state.

---

### Task 8: Add conversation and voice through the owner-approved adapters

**Files:**
- Create: `src/lib/assistant/providers/openai-responses.ts`
- Create: `src/lib/assistant/providers/azure-speech.ts`
- Create: authenticated Azure speech routes
- Create: `src/components/assistant/use-assistant-voice.ts`
- Create: `src/lib/assistant/voice-state.ts`
- Modify: `src/components/assistant/assistant-panel.tsx`
- Create: `tests/assistant-openai-provider.test.mjs`
- Create: `tests/assistant-speech-provider.test.mjs`

**Interfaces:**
- Conversation adapter implements `ConversationProvider.streamTurn` from Task 6; speech adapter supports explicit user-started capture, transcription or realtime input, synthesized/realtime response playback, interruption/stop, and typed timeout/error outcomes.
- Provider-specific code implements the selected documented contracts; no provider credentials or secrets are exposed to the browser.

- [x] **Step 1: Record the owner-approved provider choice and synthetic-data scope**

OpenAI Responses API and Azure Speech `fa-IR` are approved for implementation, local development, staging, and synthetic-data testing. Real-patient provider use remains prohibited until the separate production/privacy gate passes. Actual region, account, privacy and quality checks remain open.

- [x] **Step 2: Write fake-adapter and pure voice-state tests**

Cover start/stop, denial of microphone permission, interruption, timeout, network loss, playback failure, and text fallback.

- [x] **Step 3: Implement the conversation and speech adapters on the server**

Follow the selected provider's current official security guidance; keep credentials server-side and send only the current authorized turn/context.

- [x] **Step 4: Implement accessible voice controls**

Show microphone permission and recording state, provide stop/cancel and text fallback, avoid retaining raw audio/transcripts, and support mobile browser constraints established in Task 1.

- [x] **Step 5: Run voice adapter and state tests**

Expected: PASS for fake adapter and all failure/fallback states; real-provider checks only in an owner-approved non-production environment.

---

### Task 9: End-to-end security and acceptance review

**Files:**
- Create: `tests/assistant-access-acceptance.test.mjs`
- Modify: `IMPLEMENTATION.md`
- Modify: `PROJECT_STATUS_REPORT.md`

- [x] **Step 1: Add acceptance tests for all three roles**

Verify both staff roles can read and, after confirmation, edit patient profile, medical history, notes, chart, treatment, appointments, and doctor availability; verify patient own progress/chart/booking; patient cross-record denial; no chat persistence; no SMS/n8n activation. Use dependency-injected test doubles or a disposable test database only; fail closed if a test database is not explicitly configured.

- [x] **Step 2: Run project verification**

Run: `npx tsc --noEmit --incremental false`, `npm run lint`, `npm test`, and `npm run build`.

Final verification on the current Phase 9 implementation: `npm test` 143/143, zero failures and zero skips; TypeScript, ESLint, production build, `git diff --check`, isolated PostgreSQL/HTTP/RSC integration, and Drizzle schema consistency passed. The verification used synthetic data and a disposable local test database. No database seed/reset scripts were run.

- [x] **Step 3: Review audit and provider boundaries**

Inspect the output schemas, database audit events, logs, route responses, and provider requests for PHI/secrets leakage and verify fail-closed role checks.

- [ ] **Step 4: Update phase tracking only after owner browser review**

Record implemented scope, verification, provider decision, and remaining caveats; keep Phase 9 open until voice works for all roles and browser/mobile review is accepted. Manually review staff and patient shells at desktop/mobile widths with synthetic patients and a non-production database.

---

## Execution gates

- The owner has approved OpenAI Responses API and Azure Speech `fa-IR` for implementation, staging and synthetic-data testing only. Real-patient use requires a separate production/privacy approval after region, eligibility, contract, retention, processing, account and budget checks.
- SMS/n8n remains disabled and out of scope.
- Do not mark Phase 9 complete until all three roles pass authorization and privacy acceptance, text and voice work on desktop/mobile, and the owner accepts browser review.
