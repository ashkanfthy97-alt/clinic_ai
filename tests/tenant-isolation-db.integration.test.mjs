import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { loadModule } from "./auth-module-harness.mjs";

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || !parsed.pathname.endsWith("_test")) {
    throw new Error("Tenant isolation tests require an isolated local *_test database");
  }
  process.env.DATABASE_URL = testUrl;
}

test("two-clinic session isolation denies cross-clinic reads, writes, assistant and schedule access", { skip: !testUrl }, async () => {
  const { Pool } = await import("pg");
  const orm = await import("drizzle-orm");
  const { db } = await import("../src/db/index.ts");
  const schema = await import("../src/db/schema.ts");
  const pool = new Pool({ connectionString: testUrl, max: 4, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  const suffix = randomUUID().slice(0, 8);
  const [clinicA] = await db.insert(schema.clinics).values({ slug: `tenant-a-${suffix}`, name: "Synthetic clinic A", status: "active" }).returning();
  const [clinicB] = await db.insert(schema.clinics).values({ slug: `tenant-b-${suffix}`, name: "Synthetic clinic B", status: "active" }).returning();
  const [staffA] = await db.insert(schema.users).values({ email: `tenant-a-${suffix}@example.test`, fullName: "Synthetic A", passwordHash: "synthetic", role: "doctor" }).returning();
  const [staffB] = await db.insert(schema.users).values({ email: `tenant-b-${suffix}@example.test`, fullName: "Synthetic B", passwordHash: "synthetic", role: "doctor" }).returning();
  await db.insert(schema.clinicMemberships).values([
    { clinicId: clinicA.id, userId: staffA.id, role: "doctor", status: "active" },
    { clinicId: clinicB.id, userId: staffB.id, role: "doctor", status: "active" },
  ]);
  const [patientA] = await db.insert(schema.patients).values({ clinicId: clinicA.id, code: `TA-${suffix}`, firstName: "Synthetic", lastName: "A", phone: `+9899${suffix}0000` }).returning();
  const [patientB] = await db.insert(schema.patients).values({ clinicId: clinicB.id, code: `TB-${suffix}`, firstName: "Synthetic", lastName: "B", phone: `+9898${suffix}0000` }).returning();
  await db.insert(schema.doctorWorkingDays).values({ clinicId: clinicB.id, doctorId: staffB.id, dayOfWeek: 1, startTime: "10:00", endTime: "12:00" });

  let cookie;
  const cookieStore = { get: () => cookie ? { value: cookie } : undefined, set: (_name, value) => { cookie = value; }, delete: () => { cookie = undefined; } };
  const sessionApi = loadModule("../src/lib/session.ts", {
    "drizzle-orm": orm,
    "@/db": { db },
    "@/db/schema": schema,
    "@/lib/session-cookie": { SESSION_COOKIE: "clinic_session" },
    "@/lib/i18n": { t: { a11y: { unauthorized: "Unauthorized", forbidden: "Forbidden" } } },
    "next/headers": { cookies: async () => cookieStore },
    react: { cache: (fn) => fn },
  }, { process: { env: { SESSION_SECRET: `synthetic-tenant-${suffix}-secret` } } });

  try {
    await sessionApi.createSession({ userId: staffA.id, clinicId: clinicA.id });
    const session = await sessionApi.getSession();
    assert.equal(session.clinicId, clinicA.id);

    const patientQueries = loadModule("../src/lib/queries/patients.ts", {
      "drizzle-orm": orm,
      react: { cache: (fn) => fn },
      "@/db": { db },
      "@/db/schema": schema,
      "@/lib/session": { requireSession: async () => sessionApi.requireSession() },
    });
    assert.equal((await patientQueries.getPatientProfile(patientA.id)).id, patientA.id);
    assert.equal(await patientQueries.getPatientProfile(patientB.id), null);

    const chartActions = loadModule("../src/app/actions/chart.ts", {
      "drizzle-orm": orm,
      "next/cache": { revalidatePath: () => {} },
      "@/db": { db },
      "@/db/schema": schema,
      "@/lib/i18n": { t: { chart: { errors: { noSession: "no-session", forbidden: "forbidden", invalid: "invalid", patientNotFound: "patient-not-found", saveFailed: "save-failed" } } } },
      "@/lib/dental-chart-access": { canEditDentalChart: () => true },
      "@/lib/session": { getSession: async () => sessionApi.getSession() },
      "@/lib/status": { toothStatusValues: ["healthy", "caries", "filled", "crown", "missing", "implant", "planned_treatment"] },
    });
    const write = await chartActions.saveToothRecord(patientB.id, 11, "caries", "synthetic cross-clinic attempt");
    assert.notEqual(write.ok, true);
    assert.equal((await db.select().from(schema.toothRecords).where(orm.eq(schema.toothRecords.patientId, patientB.id))).length, 0);

    const { getAvailableSlotsForDoctor } = await import("../src/lib/queries/availability.ts");
    assert.deepEqual(await getAvailableSlotsForDoctor(staffB.id, new Date(), new Date(Date.now() + 86400000), clinicA.id), []);

    const { executeAssistantReadTool } = await import("../src/lib/assistant/tools/reads.ts");
    const assistantRead = await executeAssistantReadTool({ actor: { kind: "staff", userId: staffA.id, clinicId: clinicA.id, role: "doctor" } }, "staff.getPatientRecord", { patientId: patientB.id });
    assert.equal(assistantRead.ok, false);
    assert.equal(assistantRead.code, "not_found");

    assert.equal(await sessionApi.switchActiveClinic(clinicB.id), false);
    assert.equal((await sessionApi.getSession()).clinicId, clinicA.id);

    await db.update(schema.clinicMemberships).set({ status: "suspended" }).where(orm.and(orm.eq(schema.clinicMemberships.clinicId, clinicA.id), orm.eq(schema.clinicMemberships.userId, staffA.id)));
    assert.equal(await sessionApi.getSession(), null, "an issued session must stop working when clinic membership is suspended");
    await db.update(schema.clinicMemberships).set({ status: "active" }).where(orm.and(orm.eq(schema.clinicMemberships.clinicId, clinicA.id), orm.eq(schema.clinicMemberships.userId, staffA.id)));
    assert.equal((await sessionApi.getSession()).clinicId, clinicA.id);
    await db.update(schema.clinics).set({ status: "suspended" }).where(orm.eq(schema.clinics.id, clinicA.id));
    assert.equal(await sessionApi.getSession(), null, "an issued session must stop working when its clinic is suspended");
  } finally {
    await db.delete(schema.auditLog).where(orm.eq(schema.auditLog.actorId, staffA.id));
    await db.delete(schema.staffSessions).where(orm.inArray(schema.staffSessions.userId, [staffA.id, staffB.id]));
    await db.delete(schema.doctorWorkingDays).where(orm.eq(schema.doctorWorkingDays.clinicId, clinicB.id));
    await db.delete(schema.toothRecords).where(orm.inArray(schema.toothRecords.patientId, [patientA.id, patientB.id]));
    await db.delete(schema.clinicMemberships).where(orm.inArray(schema.clinicMemberships.userId, [staffA.id, staffB.id]));
    await db.delete(schema.patients).where(orm.inArray(schema.patients.id, [patientA.id, patientB.id]));
    await db.delete(schema.users).where(orm.inArray(schema.users.id, [staffA.id, staffB.id]));
    await db.delete(schema.clinics).where(orm.inArray(schema.clinics.id, [clinicA.id, clinicB.id]));
    await pool.end();
    await db.$client.end();
  }
});
