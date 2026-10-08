import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema.ts";

test("multi-tenant foundation defines clinic, membership, invite and platform grant tables", () => {
  for (const table of [schema.clinics, schema.clinicMemberships, schema.clinicInvitations, schema.platformRoleGrants, schema.patientIdentities]) {
    assert.ok(table, "expected every foundation table to be exported by the application schema");
  }
  assert.deepEqual(
    [schema.clinics, schema.clinicMemberships, schema.clinicInvitations, schema.platformRoleGrants, schema.patientIdentities]
      .map((table) => getTableConfig(table).name),
    ["clinics", "clinic_memberships", "clinic_invitations", "platform_role_grants", "patient_identities"],
  );
});

test("legacy clinic-owned rows gain nullable clinic scope and patient identity links", () => {
  const clinicOwned = [
    schema.patients, schema.patientAccounts, schema.doctorScheduleSettings, schema.doctorWorkingDays,
    schema.doctorWeeklyAbsences, schema.doctorTimeOff, schema.patientAccessTokens, schema.medicalHistories,
    schema.appointments, schema.toothRecords, schema.treatmentRecords, schema.auditLog,
    schema.assistantActionConfirmations, schema.staffSessions, schema.patientSessions,
    schema.publicOtpChallenges, schema.publicBookingGrants, schema.patientBookingQuotas,
  ];
  for (const table of clinicOwned) {
    const clinicId = getTableConfig(table).columns.find((column) => column.name === "clinic_id");
    assert.ok(clinicId, `${getTableConfig(table).name} should have clinic_id`);
    assert.equal(clinicId.notNull, false, "legacy rows must remain untouched until an owner mapping is approved");
  }
  const identityId = getTableConfig(schema.patients).columns.find((column) => column.name === "patient_identity_id");
  assert.ok(identityId);
  assert.equal(identityId.notNull, false);
});

test("tenant ownership constraints and invitation token storage are present", () => {
  const membership = getTableConfig(schema.clinicMemberships);
  assert.ok(membership.indexes.some((index) => index.config.name === "clinic_memberships_clinic_user_unique" && index.config.unique));
  assert.ok(membership.checks.some((check) => check.name === "clinic_memberships_role_check"));

  const invitations = getTableConfig(schema.clinicInvitations);
  assert.ok(invitations.indexes.some((index) => index.config.name === "clinic_invitations_token_hash_unique" && index.config.unique));
  assert.ok(invitations.columns.some((column) => column.name === "token_hash" && column.notNull));

  const grants = getTableConfig(schema.platformRoleGrants);
  assert.ok(grants.indexes.some((index) => index.config.name === "platform_role_grants_user_role_unique" && index.config.unique));

  const accessGrants = getTableConfig(schema.platformAccessGrants);
  assert.ok(accessGrants.columns.some((column) => column.name === "purpose" && column.notNull));
  assert.ok(accessGrants.columns.some((column) => column.name === "expires_at" && column.notNull));
  assert.ok(accessGrants.checks.some((check) => check.name === "platform_access_grants_purpose_check"));
  assert.ok(getTableConfig(schema.auditLog).columns.some((column) => column.name === "platform_access_grant_id"));
});

test("tenant foundation migrations are additive and leave legacy tenant columns nullable", () => {
  const phaseB = ["0008_clinic_tenant_foundation.sql", "0009_platform_access_grants.sql"]
    .map((name) => readFileSync(new URL(`../src/db/migrations/${name}`, import.meta.url), "utf8"))
    .join("\n");
  assert.doesNotMatch(phaseB, /\b(TRUNCATE|DROP\s+TABLE|DELETE\s+FROM)\b/i);
  assert.doesNotMatch(phaseB, /\bUPDATE\s+"?(patients|appointments|audit_log|users)\b/i);
  assert.match(phaseB, /CREATE TABLE "clinics"/);
  assert.match(phaseB, /ALTER TABLE "patients" ADD COLUMN "clinic_id" integer;/);
  assert.match(phaseB, /ALTER TABLE "appointments" ADD COLUMN "clinic_id" integer;/);
  assert.match(phaseB, /CREATE TABLE "platform_access_grants"/);
});
