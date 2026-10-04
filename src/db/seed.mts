/**
 * Seeds the clinic_ai database with demo data.
 * Idempotent: truncates all MVP tables first, then inserts fresh rows.
 *
 * Usage: npm run db:seed
 */
import { randomBytes, scryptSync } from "node:crypto";

import "./env.mts";

import { sql } from "drizzle-orm";

import { db } from "./index";
import {
  appointments,
  auditLog,
  doctorScheduleSettings,
  doctorWorkingDays,
  medicalHistories,
  patients,
  patientAccounts,
  toothRecords,
  treatmentRecords,
  users,
} from "./schema";

if (process.env.NODE_ENV === "production") {
  throw new Error("The destructive demo seed is disabled when NODE_ENV=production.");
}

/* ----------------------------- helpers ----------------------------- */

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function dob(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** All 32 adult FDI tooth numbers, upper right → lower right. */
const ALL_TEETH = [1, 2, 3, 4].flatMap((quadrant) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((position) => quadrant * 10 + position),
);

type ToothOverride = { fdi: number; status: (typeof toothRecords.$inferInsert)["status"]; note?: string };

function fullMouth(overrides: ToothOverride[]) {
  const byFdi = new Map(overrides.map((o) => [o.fdi, o]));
  return ALL_TEETH.map((fdi) => {
    const override = byFdi.get(fdi);
    return {
      fdiNumber: fdi,
      status: override?.status ?? "healthy",
      note: override?.note,
    };
  });
}

/* ------------------------------- seed ------------------------------ */

console.log("Truncating existing MVP tables…");
await db.execute(sql`
  TRUNCATE TABLE
    audit_log,
    treatment_records,
    tooth_records,
    appointments,
    medical_histories,
    patients,
    users
  RESTART IDENTITY CASCADE
`);

console.log("Inserting staff…");
const [doctor] = await db
  .insert(users)
  .values([
    {
      email: "doctor@clinic.test",
      passwordHash: hashPassword("doctor123"),
      fullName: "دکتر آوا نادری",
      role: "doctor",
      licenseNo: "DDS-2024-0187",
      calendarColor: "#2563eb",
    },
    {
      email: "reception@clinic.test",
      passwordHash: hashPassword("reception123"),
      fullName: "نرگس کریمی",
      role: "receptionist",
    },
  ])
  .returning();

console.log("Inserting patients…");
const insertedPatients = await db
  .insert(patients)
  .values([
    {
      code: "PAT-0001",
      firstName: "مریم",
      lastName: "احمدی",
      dateOfBirth: dob(1988, 4, 12),
      gender: "female",
      phone: "+98 912 234 5678",
      email: "maryam.ahmadi@clinic.test",
      address: "تهران، خیابان ولیعصر، پلاک ۱۵",
      emergencyContactName: "رضا احمدی",
      emergencyContactPhone: "+98 912 987 6543",
    },
    {
      code: "PAT-0002",
      firstName: "علی",
      lastName: "رضایی",
      dateOfBirth: dob(1975, 11, 2),
      gender: "male",
      phone: "+98 912 345 6789",
      email: "carlos.mendoza@example.com",
    },
    {
      code: "PAT-0003",
      firstName: "زهرا",
      lastName: "موسوی",
      dateOfBirth: dob(1996, 7, 21),
      gender: "female",
      phone: "+98 913 456 7890",
    },
    {
      code: "PAT-0004",
      firstName: "امیرعلی",
      lastName: "محمدی",
      dateOfBirth: dob(2001, 1, 30),
      gender: "male",
      phone: "+98 914 567 8901",
      notes: "دانشجو است و نوبت‌های عصر را ترجیح می‌دهد.",
    },
    {
      code: "PAT-0005",
      firstName: "فاطمه",
      lastName: "حسینی",
      dateOfBirth: dob(1959, 9, 8),
      gender: "female",
      phone: "+98 915 678 9012",
      status: "inactive",
    },
    {
      code: "PAT-0006",
      firstName: "محمد",
      lastName: "جعفری",
      dateOfBirth: dob(1983, 3, 17),
      gender: "male",
      phone: "+98 916 789 0123",
    },
  ])
  .returning();

const byCode = Object.fromEntries(insertedPatients.map((p) => [p.code, p]));

console.log("Creating development portal account…");
await db.insert(patientAccounts).values({
  patientId: byCode["PAT-0001"].id,
  passwordHash: hashPassword("patient123"),
  activatedAt: new Date(),
});

console.log("Setting the demo doctor's weekly availability…");
await db.insert(doctorScheduleSettings).values({ doctorId: doctor.id, defaultStartTime: "10:00", slotDurationMinutes: 90 });
await db.insert(doctorWorkingDays).values([0, 1, 2, 3, 4, 5].map((dayOfWeek) => ({
  doctorId: doctor.id, dayOfWeek, startTime: "10:00", endTime: "18:00",
})));

console.log("Inserting medical histories…");
await db.insert(medicalHistories).values([
  {
    patientId: byCode["PAT-0001"].id,
    allergies: "Penicillin",
    conditions: "Mild hypertension",
    medications: "Enalapril 5mg daily",
    alerts: "Penicillin allergy — avoid beta-lactam antibiotics",
  },
  {
    patientId: byCode["PAT-0002"].id,
    conditions: "Type 2 diabetes",
    medications: "Metformin 850mg",
    alerts: "Diabetic — watch for slow healing, schedule morning visits",
  },
  {
    patientId: byCode["PAT-0003"].id,
    allergies: "None known",
  },
  {
    patientId: byCode["PAT-0004"].id,
    alerts: "Wisdom tooth discomfort reported on lower right",
  },
  {
    patientId: byCode["PAT-0005"].id,
    conditions: "Osteoporosis",
    medications: "Alendronic acid weekly",
    alerts: "Bisphosphonate user — avoid invasive extractions, consult physician",
  },
  {
    patientId: byCode["PAT-0006"].id,
    allergies: "Latex",
    alerts: "Latex allergy — use nitrile gloves only",
  },
]);

console.log("Inserting appointments…");
const insertedAppointments = await db
  .insert(appointments)
  .values([
    {
      patientId: byCode["PAT-0001"].id,
      dentistId: doctor.id,
      startAt: at(0, 10, 0),
      endAt: at(0, 11, 30),
      status: "scheduled",
      reason: "Routine check-up",
    },
    {
      patientId: byCode["PAT-0002"].id,
      dentistId: doctor.id,
      startAt: at(0, 11, 30),
      endAt: at(0, 13, 0),
      status: "confirmed",
      reason: "Filling follow-up",
    },
    {
      patientId: byCode["PAT-0003"].id,
      dentistId: doctor.id,
      startAt: at(1, 10, 0),
      endAt: at(1, 11, 30),
      status: "scheduled",
      reason: "Cleaning",
    },
    {
      patientId: byCode["PAT-0004"].id,
      dentistId: doctor.id,
      startAt: at(3, 16, 30),
      endAt: at(3, 18, 0),
      status: "scheduled",
      reason: "Wisdom tooth consultation",
    },
    {
      patientId: byCode["PAT-0006"].id,
      dentistId: doctor.id,
      startAt: at(-1, 12, 0),
      endAt: at(-1, 12, 30),
      status: "no_show",
      reason: "Emergency — toothache",
      cancelledAt: at(-1, 12, 40),
      cancellationReason: "Patient did not arrive",
    },
    {
      patientId: byCode["PAT-0002"].id,
      dentistId: doctor.id,
      startAt: at(-7, 9, 0),
      endAt: at(-7, 9, 45),
      status: "completed",
      reason: "Composite filling",
    },
  ])
  .returning();

const completedYesterday = insertedAppointments[5];

console.log("Inserting odontograms (dental charts)…");
for (const patient of insertedPatients) {
  const overrides: ToothOverride[] =
    patient.code === "PAT-0001"
      ? [
          { fdi: 16, status: "caries", note: "Occlusal caries, plan composite" },
          { fdi: 26, status: "filled" },
          { fdi: 36, status: "missing" },
          { fdi: 46, status: "implant" },
          { fdi: 47, status: "planned_treatment", note: "Crown candidate" },
        ]
      : patient.code === "PAT-0002"
        ? [
            { fdi: 17, status: "caries" },
            { fdi: 11, status: "filled" },
          ]
        : patient.code === "PAT-0004"
          ? [
              { fdi: 36, status: "caries" },
              { fdi: 37, status: "caries" },
              { fdi: 38, status: "missing" },
            ]
          : patient.code === "PAT-0005"
            ? [
                { fdi: 21, status: "planned_treatment", note: "Veneer consult" },
                { fdi: 22, status: "filled" },
              ]
            : patient.code === "PAT-0006"
              ? [
                  { fdi: 12, status: "caries" },
                  { fdi: 22, status: "caries" },
                ]
              : [];

  await db
    .insert(toothRecords)
    .values(fullMouth(overrides).map((t) => ({ ...t, patientId: patient.id })));
}

console.log("Inserting treatment records…");
await db.insert(treatmentRecords).values([
  {
    patientId: byCode["PAT-0002"].id,
    dentistId: doctor.id,
    appointmentId: completedYesterday.id,
    performedAt: completedYesterday.startAt,
    toothRef: 17,
    procedure: "Composite filling (occlusal)",
    notes: "Local anesthesia, no complications. Advised 6-month check.",
  },
  {
    patientId: byCode["PAT-0001"].id,
    dentistId: doctor.id,
    performedAt: at(-14, 9, 0),
    procedure: "Prophylaxis (full mouth)",
    notes: "Moderate tartar, improved vs previous visit.",
  },
]);

console.log("Writing audit trail…");
await db.insert(auditLog).values({
  actorId: doctor.id,
  action: "seed.run",
  entity: "system",
  entityId: null,
  diff: JSON.stringify({
    note: "Database seeded with demo data",
    users: 2,
    patients: insertedPatients.length,
    appointments: insertedAppointments.length,
  }),
});

console.log(`
✔ Seed complete.

  Staff logins (development only):
    doctor@clinic.test      → doctor123      (دکتر آوا نادری)
    reception@clinic.test   → reception123   (نرگس کریمی)
  Patient portal (development only):
    maryam.ahmadi@clinic.test → patient123  (مریم احمدی)

  Patients: ${insertedPatients.length} (PAT-0001 … PAT-0006)
  Appointments: ${insertedAppointments.length} (today, past & upcoming)
  Dental charts: 32 teeth per patient, with varied statuses
`);

process.exit(0);
