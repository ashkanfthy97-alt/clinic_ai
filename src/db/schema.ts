import { sql } from "drizzle-orm";
import { clinics } from "./clinic-core-schema";
export { clinicStatusEnum, clinics } from "./clinic-core-schema";
export { publicOtpChallenges, publicBookingGrants, patientBookingQuotas } from "./booking-schema";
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
export const clinicMembershipRoleEnum = pgEnum("clinic_membership_role", ["owner", "doctor", "receptionist"]);
export const clinicMembershipStatusEnum = pgEnum("clinic_membership_status", ["active", "suspended"]);
export const clinicInvitationRoleEnum = pgEnum("clinic_invitation_role", ["doctor", "receptionist"]);
export const platformRoleEnum = pgEnum("platform_role", ["super_admin"]);
export const platformAccessScopeEnum = pgEnum("platform_access_scope", ["read_only", "read_write"]);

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

/** One global login may hold memberships in multiple independent clinics. */
export const clinicMemberships = pgTable("clinic_memberships", {
  id: serial("id").primaryKey(),
  clinicId: integer("clinic_id").notNull().references(() => clinics.id, { onDelete: "restrict" }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: clinicMembershipRoleEnum("role").notNull(),
  status: clinicMembershipStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("clinic_memberships_clinic_user_unique").on(table.clinicId, table.userId),
  index("clinic_memberships_user_status_idx").on(table.userId, table.status),
  check("clinic_memberships_role_check", sql`${table.role} IN ('owner', 'doctor', 'receptionist')`),
]);

/** Raw invitation tokens are never stored; only their SHA-256 hex digest is persisted. */
export const clinicInvitations = pgTable("clinic_invitations", {
  id: serial("id").primaryKey(),
  clinicId: integer("clinic_id").notNull().references(() => clinics.id, { onDelete: "restrict" }),
  emailNormalized: varchar("email_normalized", { length: 255 }).notNull(),
  role: clinicInvitationRoleEnum("role").notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  invitedByUserId: integer("invited_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  acceptedByUserId: integer("accepted_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("clinic_invitations_token_hash_unique").on(table.tokenHash),
  index("clinic_invitations_clinic_email_idx").on(table.clinicId, table.emailNormalized, table.createdAt),
  check("clinic_invitations_role_check", sql`${table.role} IN ('doctor', 'receptionist')`),
]);

/** One-time phone verification for pending public clinic-owner registration. */
export const clinicRegistrationChallenges = pgTable("clinic_registration_challenges", {
  id: varchar("id", { length: 48 }).primaryKey(),
  clinicId: integer("clinic_id").notNull().references(() => clinics.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  phoneHash: varchar("phone_hash", { length: 64 }).notNull(),
  codeHash: varchar("code_hash", { length: 64 }).notNull(),
  deviceHash: varchar("device_hash", { length: 64 }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  delivered: boolean("delivered").notNull().default(false),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("clinic_registration_challenges_phone_created_idx").on(table.phoneHash, table.createdAt),
]);

/** Platform authorization is separate from clinic membership and legacy staff role. */
export const platformRoleGrants = pgTable("platform_role_grants", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  role: platformRoleEnum("role").notNull(),
  grantedByUserId: integer("granted_by_user_id").references(() => users.id, { onDelete: "set null" }),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("platform_role_grants_user_role_unique").on(table.userId, table.role).where(sql`${table.revokedAt} IS NULL`),
  index("platform_role_grants_active_role_idx").on(table.role, table.revokedAt),
]);

/** Explicit, expiring support access into a clinic workspace; each use is linked from audit_log. */
export const platformAccessGrants = pgTable("platform_access_grants", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  clinicId: integer("clinic_id").notNull().references(() => clinics.id, { onDelete: "restrict" }),
  scope: platformAccessScopeEnum("scope").notNull(),
  purpose: varchar("purpose", { length: 280 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("platform_access_grants_user_expiry_idx").on(table.userId, table.expiresAt, table.revokedAt),
  index("platform_access_grants_clinic_expiry_idx").on(table.clinicId, table.expiresAt, table.revokedAt),
  check("platform_access_grants_purpose_check", sql`length(trim(${table.purpose})) BETWEEN 12 AND 280`),
]);

/** Independent Super Admin sessions do not depend on membership in an active clinic. */
export const platformSessions = pgTable("platform_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  passwordFingerprint: varchar("password_fingerprint", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("platform_sessions_token_hash_unique").on(table.tokenHash),
  index("platform_sessions_user_expiry_idx").on(table.userId, table.expiresAt),
]);

/** Global identity has no unique phone/email constraint; families can share contact details. */
export const patientIdentities = pgTable("patient_identities", {
  id: serial("id").primaryKey(),
  firstName: varchar("first_name", { length: 80 }).notNull(),
  lastName: varchar("last_name", { length: 80 }).notNull(),
  dateOfBirth: timestamp("date_of_birth", { withTimezone: true }),
  gender: varchar("gender", { length: 20 }),
  phone: varchar("phone", { length: 40 }).notNull(),
  email: varchar("email", { length: 255 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */

export const patients = pgTable(
  "patients",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    identityId: integer("patient_identity_id").references(() => patientIdentities.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    defaultStartTime: time("default_start_time").notNull().default("10:00"),
    slotDurationMinutes: integer("slot_duration_minutes").notNull().default(90),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("doctor_schedule_settings_doctor_clinic_unique").on(table.doctorId, table.clinicId),
    check("doctor_schedule_settings_duration_check", sql`${table.slotDurationMinutes} BETWEEN 15 AND 480`),
  ],
);

export const doctorWorkingDays = pgTable(
  "doctor_working_days",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(), // Tehran-local: Saturday=0 ... Friday=6
    startTime: time("start_time").notNull().default("10:00"),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    uniqueIndex("doctor_working_days_doctor_clinic_day_unique").on(table.doctorId, table.clinicId, table.dayOfWeek),
    check("doctor_working_days_day_check", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("doctor_working_days_time_check", sql`${table.endTime} > ${table.startTime}`),
  ],
);

export const doctorWeeklyAbsences = pgTable(
  "doctor_weekly_absences",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    index("doctor_weekly_absences_doctor_clinic_day_idx").on(table.doctorId, table.clinicId, table.dayOfWeek),
    check("doctor_weekly_absences_day_check", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("doctor_weekly_absences_time_check", sql`${table.endTime} > ${table.startTime}`),
  ],
);

export const doctorTimeOff = pgTable(
  "doctor_time_off",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    doctorId: integer("doctor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: varchar("reason", { length: 255 }),
  },
  (table) => [
    index("doctor_time_off_doctor_clinic_range_idx").on(table.doctorId, table.clinicId, table.startsAt, table.endsAt),
    check("doctor_time_off_range_check", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

export const patientAccessTokens = pgTable(
  "patient_access_tokens",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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

/** Short-lived, one-time password recovery proofs. Codes and browser secrets are stored only as keyed/hash digests. */
export const passwordResetChallenges = pgTable("password_reset_challenges", {
  id: varchar("id", { length: 48 }).primaryKey(),
  actorType: varchar("actor_type", { length: 16 }).notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  patientAccountId: integer("patient_account_id").references(() => patientAccounts.id, { onDelete: "cascade" }),
  clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "cascade" }),
  browserTokenHash: varchar("browser_token_hash", { length: 64 }).notNull(),
  codeHash: varchar("code_hash", { length: 64 }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  delivered: boolean("delivered").notNull().default(false),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("password_reset_challenges_user_created_idx").on(table.userId, table.createdAt),
  index("password_reset_challenges_patient_created_idx").on(table.patientAccountId, table.createdAt),
  check("password_reset_challenges_actor_check", sql`(${table.actorType} = 'staff' AND ${table.userId} IS NOT NULL AND ${table.patientAccountId} IS NULL AND ${table.clinicId} IS NULL) OR (${table.actorType} = 'patient' AND ${table.userId} IS NULL AND ${table.patientAccountId} IS NOT NULL AND ${table.clinicId} IS NOT NULL)`),
  check("password_reset_challenges_attempts_check", sql`${table.attempts} BETWEEN 0 AND 5`),
]);

/* ------------------------------------------------------------------ */
/* Medical history (1:1 with patients)                                 */
/* ------------------------------------------------------------------ */

export const medicalHistories = pgTable(
  "medical_histories",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    platformAccessGrantId: integer("platform_access_grant_id").references(() => platformAccessGrants.id, { onDelete: "restrict" }),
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
  (table) => [
    index("audit_log_entity_idx").on(table.entity, table.entityId),
    index("audit_log_platform_access_grant_idx").on(table.platformAccessGrantId),
  ],
);

/* ------------------------------------------------------------------ */
/* One-time assistant action confirmations                             */
/* ------------------------------------------------------------------ */

export const assistantActionConfirmations = pgTable(
  "assistant_action_confirmations",
  {
    id: serial("id").primaryKey(),
    clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
  clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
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
  clinicId: integer("clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  passwordFingerprint: varchar("password_fingerprint", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("patient_sessions_token_hash_unique").on(table.tokenHash),
  index("patient_sessions_account_expiry_idx").on(table.patientAccountId, table.expiresAt),
]);
