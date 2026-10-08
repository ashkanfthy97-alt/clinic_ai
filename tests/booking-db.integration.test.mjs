import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!["127.0.0.1", "localhost"].includes(parsed.hostname) || !parsed.pathname.endsWith("_test")) throw new Error("Integration tests require an isolated local *_test database");
  process.env.DATABASE_URL = testUrl;
}

test("PostgreSQL booking and assistant regression tests", { skip: !testUrl }, async (t) => {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../src/db/index.ts");
  const schema = await import("../src/db/schema.ts");
  const { getAvailableSlotsForDoctor } = await import("../src/lib/queries/availability.ts");
  const { clinicDayRange, shiftClinicDate, toClinicDateTimeLocal, parseClinicDateTimeLocal } = await import("../src/lib/clinic-time.ts");
  const { proposeAssistantWrite, confirmAssistantWrite } = await import("../src/lib/assistant/tools/writes.ts");
  const pool = new Pool({ connectionString: testUrl, max: 2, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  const limitedDb = drizzle(pool, { schema });
  const suffix = randomUUID();
  const [clinic] = await db.insert(schema.clinics).values({ slug: `booking-test-${suffix.slice(0, 8)}`, name: "Synthetic booking clinic", status: "active" }).returning();
  const [doctor] = await db.insert(schema.users).values({ email: `${suffix}@audit.invalid`, fullName: "پزشک آزمایشی", role: "doctor", passwordHash: "synthetic-not-a-password" }).returning();
  await db.insert(schema.clinicMemberships).values({ clinicId: clinic.id, userId: doctor.id, role: "doctor", status: "active" });
  const [patient] = await db.insert(schema.patients).values({ clinicId: clinic.id, code: `T-${suffix.slice(0, 12)}`, firstName: "بیمار", lastName: "آزمایشی", phone: "09120000000", notes: "initial" }).returning();
  await db.insert(schema.doctorWorkingDays).values(Array.from({ length: 7 }, (_, dayOfWeek) => ({ clinicId: clinic.id, doctorId: doctor.id, dayOfWeek, startTime: "10:00", endTime: "13:00" })));
  const day = shiftClinicDate(new Date(), 30);
  const range = clinicDayRange(day);
  const startAt = parseClinicDateTimeLocal(`${toClinicDateTimeLocal(day).slice(0, 10)}T10:00`);
  const actor = { kind: "staff", userId: doctor.id, clinicId: clinic.id, role: "doctor" };
  try {
    await t.test("supplied transaction is authoritative and ten competing bookings finish with one winner on a two-connection pool", async () => {
      const originalQuery = db.$client.query;
      db.$client.query = () => { throw new Error("Availability acquired the global pool instead of its transaction"); };
      try {
        const outcomes = await Promise.allSettled(Array.from({ length: 10 }, () => limitedDb.transaction(async (tx) => {
          await tx.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, doctor.id)).for("update");
          const slots = await getAvailableSlotsForDoctor(doctor.id, range.start, range.end, clinic.id, tx);
          const slot = slots.find((value) => value.startAt.getTime() === startAt.getTime());
          if (!slot) return false;
          await tx.insert(schema.appointments).values({ clinicId: clinic.id, patientId: patient.id, dentistId: doctor.id, startAt: slot.startAt, endAt: slot.endAt });
          return true;
        })));
        assert.equal(outcomes.filter((value) => value.status === "rejected").length, 0);
        assert.equal(outcomes.filter((value) => value.status === "fulfilled" && value.value).length, 1);
      } finally { db.$client.query = originalQuery; }
    });
    await t.test("availability spans multiple weeks and a month boundary", async () => {
      const monthEnd = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0, 12));
      const from = clinicDayRange(monthEnd).start;
      const to = shiftClinicDate(from, 15);
      const slots = await getAvailableSlotsForDoctor(doctor.id, from, to, clinic.id, limitedDb);
      assert.equal(new Set(slots.map((slot) => toClinicDateTimeLocal(slot.startAt).slice(0, 10))).size, 15);
      assert.ok(slots.some((slot) => slot.startAt >= shiftClinicDate(from, 8)));
    });
    await t.test("a change immediately before confirmation transaction cannot be overwritten", async () => {
      const input = { patientId: patient.id, notes: "approved replacement" };
      const proposal = await proposeAssistantWrite({ actor }, "staff.updatePatientNote", input);
      assert.equal(proposal.ok, true);
      const originalConnect = db.$client.connect;
      let intercepted = false;
      db.$client.connect = async function (...args) {
        if (!intercepted && args.length === 0) {
          intercepted = true;
          await pool.query("UPDATE patients SET notes = $1 WHERE id = $2", ["new clinical edit", patient.id]);
        }
        return originalConnect.apply(this, args);
      };
      let result;
      try { result = await confirmAssistantWrite({ actor }, proposal.confirmationId, "staff.updatePatientNote", input); }
      finally { db.$client.connect = originalConnect; }
      assert.equal(result.ok, false);
      const [current] = await db.select({ notes: schema.patients.notes }).from(schema.patients).where(eq(schema.patients.id, patient.id));
      assert.equal(current.notes, "new clinical edit");
    });
    await t.test("reschedule preview contains precisely the new end time", async () => {
      const [appointment] = await db.insert(schema.appointments).values({ clinicId: clinic.id, patientId: patient.id, dentistId: doctor.id, startAt: shiftClinicDate(day, 3), endAt: new Date(shiftClinicDate(day, 3).getTime() + 90 * 60000) }).returning();
      const nextStart = parseClinicDateTimeLocal(`${toClinicDateTimeLocal(shiftClinicDate(day, 1)).slice(0, 10)}T10:00`);
      const proposal = await proposeAssistantWrite({ actor }, "staff.updateAppointment", { appointmentId: appointment.id, startAt: nextStart.toISOString() });
      assert.equal(proposal.ok, true);
      assert.equal(new Date(proposal.preview.after.endAt).getTime(), nextStart.getTime() + 90 * 60000);
    });
    await t.test("assistant rejects final appointment edits and checked-in cancellations/rescheduling", async () => {
      const nextStart = parseClinicDateTimeLocal(`${toClinicDateTimeLocal(shiftClinicDate(day, 5)).slice(0, 10)}T10:00`);
      for (const status of ["completed", "cancelled", "no_show"]) {
        const [row] = await db.insert(schema.appointments).values({ clinicId: clinic.id, patientId: patient.id, dentistId: doctor.id, startAt: shiftClinicDate(day, 4), endAt: new Date(shiftClinicDate(day, 4).getTime() + 90 * 60000), status }).returning();
        assert.equal((await proposeAssistantWrite({ actor }, "staff.updateAppointment", { appointmentId: row.id, startAt: nextStart.toISOString() })).ok, false);
      }
      const [row] = await db.insert(schema.appointments).values({ clinicId: clinic.id, patientId: patient.id, dentistId: doctor.id, startAt: shiftClinicDate(day, 4), endAt: new Date(shiftClinicDate(day, 4).getTime() + 90 * 60000) }).returning();
      const cancel = await proposeAssistantWrite({ actor }, "staff.cancelAppointment", { appointmentId: row.id });
      assert.equal(cancel.ok, true);
      await db.insert(schema.auditLog).values({ clinicId: clinic.id, actorId: doctor.id, entity: "appointments", entityId: String(row.id), action: "appointment.check-in" });
      assert.equal((await confirmAssistantWrite({ actor }, cancel.confirmationId, "staff.cancelAppointment", { appointmentId: row.id })).ok, false);
      assert.equal((await proposeAssistantWrite({ actor }, "staff.updateAppointment", { appointmentId: row.id, startAt: nextStart.toISOString() })).ok, false);
    });
    await t.test("audit failure rolls back mutation and confirmation consumption; retry executes once", async () => {
      const input = { patientId: patient.id, notes: "atomic approved value" };
      const proposal = await proposeAssistantWrite({ actor }, "staff.updatePatientNote", input);
      assert.equal(proposal.ok, true);
      const [{ notes: previous }] = await db.select({ notes: schema.patients.notes }).from(schema.patients).where(eq(schema.patients.id, patient.id));
      const functionName = `clinic_audit_fail_${suffix.replaceAll("-", "")}`;
      await pool.query(`CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'assistant.staff.updatePatientNote' AND NEW.entity_id = '${patient.id}' THEN RAISE EXCEPTION 'synthetic audit failure'; END IF; RETURN NEW; END $$`);
      await pool.query(`CREATE TRIGGER ${functionName} BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION ${functionName}()`);
      try {
        assert.equal((await confirmAssistantWrite({ actor }, proposal.confirmationId, "staff.updatePatientNote", input)).ok, false);
        const [{ notes }] = await db.select({ notes: schema.patients.notes }).from(schema.patients).where(eq(schema.patients.id, patient.id));
        assert.equal(notes, previous);
      } finally {
        await pool.query(`DROP TRIGGER ${functionName} ON audit_log`);
        await pool.query(`DROP FUNCTION ${functionName}()`);
      }
      assert.equal((await confirmAssistantWrite({ actor }, proposal.confirmationId, "staff.updatePatientNote", input)).ok, true);
      assert.equal((await confirmAssistantWrite({ actor }, proposal.confirmationId, "staff.updatePatientNote", input)).ok, false);
      const [{ notes }] = await db.select({ notes: schema.patients.notes }).from(schema.patients).where(eq(schema.patients.id, patient.id));
      assert.equal(notes, "atomic approved value");
    });
  } finally {
    await db.delete(schema.auditLog).where(eq(schema.auditLog.actorId, doctor.id));
    await db.delete(schema.appointments).where(eq(schema.appointments.dentistId, doctor.id));
    await db.delete(schema.patients).where(eq(schema.patients.id, patient.id));
    await db.delete(schema.users).where(eq(schema.users.id, doctor.id));
    await pool.end();
    await db.$client.end();
  }
});
