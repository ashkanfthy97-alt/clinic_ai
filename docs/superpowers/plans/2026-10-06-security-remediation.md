# Phase 9 Security Remediation Implementation Plan

> Execute the approved remediation mission using systematic debugging, TDD and verification-before-completion. Independent domains may run in parallel.

**Goal:** Resolve the twelve confirmed review findings without promoting or deploying Phase 9.
**Architecture:** Authenticate before protected reads; persist expiring/revocable staff sessions. Keep authoritative booking reads inside their transaction, share appointment mutation rules, and revalidate confirmed state under locks in the same transaction. Clean up all voice resources and bound provider usage server-side.
**Tech Stack:** Next.js 16, PostgreSQL, Drizzle, Node test runner.
**Spec:** Owner mission attachment `7e88975b-2fcf-4c4f-963a-c22b3b3e05af/Pasted text.txt`.

## Global Constraints
- Work only on codex/phase9-assistant; no merge, push, deployment, provider activation or real patient data.
- Write and run failing regression tests before each fix; keep all existing assertions.
- No dependency changes. Additive migrations must not change existing records silently.
- Completion requires typecheck, lint, full tests, production build and an explicit report of integration limits.

## Tasks
1. Authentication: session expiry/revocation; gate all staff reads; throttle public login/activation. Tests: invalid/expired/revoked cookie, logout replay, inactive account, no unauthorized SQL, normal/RSC response, cheap token validation.
2. Booking: `getAvailableSlotsForDoctor(doctorId, from, to, executor?)` uses its supplied executor; every transaction passes tx. Generate each local day in a bounded 90-day range. Tests: multi-week/month, parallel booking under a constrained pool, no second connection.
3. Appointment rules: shared deterministic policy for action/reschedule/check-in state plus repository check-in predicate. UI and assistant consume it. Tests: final states, checked-in cancellation/reschedule and valid operations.
4. Confirmation: lock relevant records in consistent order before loading the preview inside the transaction; bind consumed confirmation to that preview, mutate and audit atomically. Tests: changed clinical state before execution, replay, rollback; reschedule preview uses new endAt.
5. Tool inputs/clock: optional note/reason defaults match schema; controlled test dates. Tests: minimum input, malformed input, future-date semantics with frozen clock.
6. Voice: unmount and every close path releases tracks/context/audio/request resources; generation guard for late permission and post-cancel upload. Tests: Escape, navigation, delayed permission, repeat cycles.
7. Provider guard: DB-backed configurable actor rate and shared leases, deduplication and expiry/release. Tests: concurrent requests, duplicate request, failure/release, expired leases and denied limits without provider calls.
8. Integration: inspect all changes, journal migrations, run verification and synthetic HTTP/RSC regression; inspect tracked changes for secrets. Record unresolved PostgreSQL/provider/VPS work in the remediation report.

## Review Focus
- Clinical upsert when the child record does not yet exist: parent locks must serialize normal and assistant mutations.
- Lock ordering between booking, rescheduling and confirmation must not create a cycle.
- Cancellation between microphone context close and upload must prevent upload.
- Provider leases must expire after process failure and work across instances.
- Public redirect bodies and RSC responses must contain no protected data.

## Execution Ledger
- Starting commit: abf00c7c946196bdf118c31eeb26a1c51e7c9bd5; clean Phase 9 worktree.
- Ruling: execute the owner's explicit fix-and-verify mission without another plan-approval pause; leave all work uncommitted for independent review.
- Authentication, voice and provider limits delegated with disjoint ownership; booking/confirmation/domain rules handled by primary agent.
