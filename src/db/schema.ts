import { sql } from "drizzle-orm";
export { assistantProviderOperations, assistantProviderWindows } from "./provider-limit-schema";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  time,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const userRoleEnum = pgEnum("user_role", ["doctor", "receptionist"]);

export const patientStatusEnum = pgEnum("patient_status", [
  "active",
  "inactive",
]);

export const appointmentStatusEnum = pgEnum("appointment_status", [
  "scheduled",
  "confirmed",
  "cancelled",
  "completed",
  "no_show",
]);

export const toothStatusEnum = pgEnum("tooth_status", [
  "healthy",
  "caries",
  "filled",
  "crown",
  "missing",
  "implant",
  "planned_treatment",
]);

/* ------------------------------------------------------------------ */
/* Staff accounts (doctor | receptionist)                              */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    role: userRoleEnum("role").notNull().default("receptionist"),
    // Doctor-only fields (null for receptionists)
    licenseNo: varchar("license_no", { length: 60 }),
    calendarColor: varchar("calendar_color", { length: 9 }),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */

export const patients = pgTable(
  "patients",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 20 }).notNull(), // e.g. PAT-0001
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    dateOfBirth: timestamp("date_of_birth", { withTimezone: true }),
    gender: varchar("gender", { length: 20 }),
    phone: varchar("phone", { length: 40 }).notNull(),
    email: varchar("email", { length: 255 }),
    address: text("address"),
    emergencyContactName: varchar("emergency_contact_name", { length: 120 }),
    emergencyContactPhone: varchar("emergency_contact_phone", { length: 40 }),
    notes: text("notes"),
    status: patientStatusEnum("status").notNull().default("active"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }), // soft delete
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("patients_code_unique").on(table.code),
    index("patients_last_name_idx").on(table.lastName),
  ],
);

/* ------------------------------------------------------------------ */
/* Patient portal and doctor availability                              */
/* ------------------------------------------------------------------ */

export const patientAccounts = pgTable(
  "patient_accounts",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
    passwordHash: text("password_hash"),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("patient_accounts_patient_unique").on(table.patientId)],
);

export const doctorScheduleSettings = pgTable(
  "doctor_schedule_settings",
  {
    id: serial("id").primaryKey(),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    defaultStartTime: time("default_start_time").notNull().default("10:00"),
    slotDurationMinutes: integer("slot_duration_minutes").notNull().default(90),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("doctor_schedule_settings_doctor_unique").on(table.doctorId),
    check("doctor_schedule_settings_duration_check", sql`${table.slotDurationMinutes} BETWEEN 15 AND 480`),
  ],
);

export const doctorWorkingDays = pgTable(
  "doctor_working_days",
  {
    id: serial("id").primaryKey(),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(), // Tehran-local: Saturday=0 ... Friday=6
    startTime: time("start_time").notNull().default("10:00"),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    uniqueIndex("doctor_working_days_doctor_day_unique").on(table.doctorId, table.dayOfWeek),
    check("doctor_working_days_day_check", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("doctor_working_days_time_check", sql`${table.endTime} > ${table.startTime}`),
  ],
);

export const doctorWeeklyAbsences = pgTable(
  "doctor_weekly_absences",
  {
    id: serial("id").primaryKey(),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    index("doctor_weekly_absences_doctor_day_idx").on(table.doctorId, table.dayOfWeek),
    check("doctor_weekly_absences_day_check", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("doctor_weekly_absences_time_check", sql`${table.endTime} > ${table.startTime}`),
  ],
);

export const doctorTimeOff = pgTable(
  "doctor_time_off",
  {
    id: serial("id").primaryKey(),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: varchar("reason", { length: 255 }),
  },
  (table) => [
    index("doctor_time_off_doctor_range_idx").on(table.doctorId, table.startsAt, table.endsAt),
    check("doctor_time_off_range_check", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const patientAccessTokens = pgTable(
  "patient_access_tokens",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    purpose: varchar("purpose", { length: 32 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdByUserId: integer("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("patient_access_tokens_hash_unique").on(table.tokenHash),
    index("patient_access_tokens_patient_purpose_idx").on(table.patientId, table.purpose, table.expiresAt),
    check("patient_access_tokens_purpose_check", sql`${table.purpose} IN ('activation', 'portal_access')`),
  ],
);

export const patientAuthRateLimits = pgTable(
  "patient_auth_rate_limits",
  {
    id: serial("id").primaryKey(),
    keyHash: varchar("key_hash", { length: 64 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("patient_auth_rate_limits_key_unique").on(table.keyHash)],
);

/* ------------------------------------------------------------------ */
/* Medical history (1:1 with patients)                                 */
/* ------------------------------------------------------------------ */

export const medicalHistories = pgTable(
  "medical_histories",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    allergies: text("allergies"),
    conditions: text("conditions"),
    medications: text("medications"),
    // Short, safety-critical text shown to receptionists (e.g. "Penicillin allergy")
    alerts: text("alerts"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("medical_histories_patient_unique").on(table.patientId)],
);

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */

export const appointments = pgTable(
  "appointments",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    dentistId: integer("dentist_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    status: appointmentStatusEnum("status").notNull().default("scheduled"),
    reason: varchar("reason", { length: 255 }),
    notes: text("notes"),
    // Set when status = cancelled / no_show
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }), // soft delete
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Lookup pattern for the calendar: "show me this dentist's week"
    index("appointments_dentist_start_idx").on(table.dentistId, table.startAt),
    index("appointments_patient_idx").on(table.patientId),
  ],
);

/* ------------------------------------------------------------------ */
/* Dental chart (odontogram) — one row per tooth per patient           */
/* ------------------------------------------------------------------ */

export const toothRecords = pgTable(
  "tooth_records",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    // FDI notation: 11-18, 21-28, 31-38, 41-48
    fdiNumber: integer("fdi_number").notNull(),
    status: toothStatusEnum("status").notNull().default("healthy"),
    note: text("note"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("tooth_records_patient_fdi_unique").on(
      table.patientId,
      table.fdiNumber,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Treatment records — what was actually done at a visit               */
/* ------------------------------------------------------------------ */

export const treatmentRecords = pgTable(
  "treatment_records",
  {
    id: serial("id").primaryKey(),
    patientId: integer("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "restrict" }),
    dentistId: integer("dentist_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    // Nullable: charting may happen outside a booked appointment
    appointmentId: integer("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    performedAt: timestamp("performed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // FDI tooth this record refers to (nullable for whole-mouth procedures)
    toothRef: integer("tooth_ref"),
    // Free text for MVP; becomes the FK source when a services catalog is added
    procedure: varchar("procedure", { length: 255 }).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("treatment_records_patient_idx").on(table.patientId)],
);

/* ------------------------------------------------------------------ */
/* Audit log — append-only trail of every mutation                     */
/* ------------------------------------------------------------------ */

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    actorId: integer("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    patientAccountId: integer("patient_account_id").references(() => patientAccounts.id, { onDelete: "set null" }),
    action: varchar("action", { length: 80 }).notNull(), // e.g. "patient.create"
    entity: varchar("entity", { length: 60 }).notNull(), // e.g. "patients"
    entityId: varchar("entity_id", { length: 60 }),
    // JSON snapshot of what changed
    diff: text("diff"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("audit_log_entity_idx").on(table.entity, table.entityId)],
);

/* ------------------------------------------------------------------ */
/* One-time assistant action confirmations                             */
/* ------------------------------------------------------------------ */

export const assistantActionConfirmations = pgTable(
  "assistant_action_confirmations",
  {
    id: serial("id").primaryKey(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    actorType: varchar("actor_type", { length: 16 }).notNull(),
    actorId: integer("actor_id").notNull(),
    patientAccountId: integer("patient_account_id").references(() => patientAccounts.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 20 }).notNull(),
    tool: varchar("tool", { length: 80 }).notNull(),
    payloadHash: varchar("payload_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("assistant_action_confirmations_token_hash_unique").on(table.tokenHash),
    index("assistant_action_confirmations_actor_expiry_idx").on(table.actorType, table.actorId, table.expiresAt),
    check(
      "assistant_action_confirmations_actor_role_check",
      sql`(${table.actorType} = 'staff' AND ${table.role} IN ('doctor', 'receptionist') AND ${table.patientAccountId} IS NULL) OR (${table.actorType} = 'patient' AND ${table.role} = 'patient' AND ${table.patientAccountId} IS NOT NULL)`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Inferred types (import these in app code)                           */
/* ------------------------------------------------------------------ */

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Patient = typeof patients.$inferSelect;
export type NewPatient = typeof patients.$inferInsert;
export type MedicalHistory = typeof medicalHistories.$inferSelect;
export type NewMedicalHistory = typeof medicalHistories.$inferInsert;
export type Appointment = typeof appointments.$inferSelect;
export type NewAppointment = typeof appointments.$inferInsert;
export type ToothRecord = typeof toothRecords.$inferSelect;
export type NewToothRecord = typeof toothRecords.$inferInsert;
export type TreatmentRecord = typeof treatmentRecords.$inferSelect;
export type NewTreatmentRecord = typeof treatmentRecords.$inferInsert;
export type AuditLogEntry = typeof auditLog.$inferSelect;

/* Persisted staff session revocation and expiry. Legacy cookies require fresh login. */
export const staffSessions = pgTable("staff_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  passwordFingerprint: varchar("password_fingerprint", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  // Match PostgreSQL's constraint name from the already approved inline REFERENCES migration.
  foreignKey({ name: "staff_sessions_user_id_fkey", columns: [table.userId], foreignColumns: [users.id] }).onDelete("cascade"),
  uniqueIndex("staff_sessions_token_hash_unique").on(table.tokenHash),
  index("staff_sessions_user_expiry_idx").on(table.userId, table.expiresAt),
]);

/* Persisted patient portal sessions so logout and password changes invalidate replayed cookies. */
export const patientSessions = pgTable("patient_sessions", {
  id: serial("id").primaryKey(),
  patientAccountId: integer("patient_account_id").notNull().references(() => patientAccounts.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  passwordFingerprint: varchar("password_fingerprint", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("patient_sessions_token_hash_unique").on(table.tokenHash),
  index("patient_sessions_account_expiry_idx").on(table.patientAccountId, table.expiresAt),
]);
