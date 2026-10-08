import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../src/db/migrations/0010_meshgin_legacy_backfill.sql", import.meta.url), "utf8");

test("legacy ownership migration targets the confirmed Meshgin clinic and is rerunnable", () => {
  assert.match(migration, /'meshgin-clinic'/);
  assert.match(migration, /'مشگین کلینیک'/);
  assert.match(migration, /ON CONFLICT\s*\(\s*slug\s*\)\s+DO NOTHING/i);
  assert.match(migration, /WHERE\s+clinic_id\s+IS\s+NULL/i);
  assert.match(migration, /patient_identity_id\s+IS\s+NULL/i);
  assert.match(migration, /ON CONFLICT\s*\(\s*clinic_id\s*,\s*user_id\s*\)\s+DO NOTHING/i);
});

test("every legacy clinic-owned record family receives the confirmed clinic id", () => {
  for (const table of [
    "patients", "patient_accounts", "doctor_schedule_settings", "doctor_working_days",
    "doctor_weekly_absences", "doctor_time_off", "patient_access_tokens", "medical_histories",
    "appointments", "tooth_records", "treatment_records", "audit_log",
    "assistant_action_confirmations", "staff_sessions", "patient_sessions",
    "public_otp_challenges", "public_booking_grants", "patient_booking_quotas",
  ]) {
    assert.match(migration, new RegExp(`UPDATE\\s+${table}\\b[\\s\\S]*?SET\\s+clinic_id`, "i"), `${table} must be tenant-mapped`);
  }
  assert.match(migration, /role::text::clinic_membership_role/i);
  assert.match(migration, /tenant\.legacy_backfill\.meshgin\.v1/i);
});

test("ownership backfill never truncates or deletes legacy clinical data", () => {
  assert.doesNotMatch(migration, /\b(TRUNCATE|DROP\s+TABLE|DELETE\s+FROM)\b/i);
});
