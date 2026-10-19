import type { InsuranceContracts, PatientInsurance } from "@/lib/insurance";
import { assistantProviderWindows, assistantProviderOperations } from "./provider-limit-schema";
export { assistantProviderWindows, assistantProviderOperations } from "./provider-limit-schema";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { medicalBuildings } from "./medical-building-schema";
export { medicalBuildings } from "./medical-building-schema";

export const platformRoleEnum = pgEnum("platform_role", [
  "member",
  "platform_admin",
]);
export const clinicStatusEnum = pgEnum("clinic_status", [
  "pending_setup",
  "active",
  "suspended",
]);
export const clinicApplicationStatusEnum = pgEnum("clinic_application_status", [
  "pending",
  "approved",
  "rejected",
  "request_changes",
]);
export const clinicMembershipRoleEnum = pgEnum("clinic_membership_role", [
  "owner",
  "manager",
  "doctor",
  "receptionist",
  "patient",
]);
export const staffInviteRoleEnum = pgEnum("staff_invite_role", [
  "owner",
  "manager",
  "doctor",
  "receptionist",
]);

export const profileStatusEnum = pgEnum("profile_status", [
  "draft",
  "pending_review",
  "published",
  "changes_requested",
  "suspended",
]);
export const mediaStatusEnum = pgEnum("media_status", [
  "pending_review",
  "approved",
  "rejected",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash"),
    accountKind: text("account_kind").notNull().default("staff"),
    medicalLicenseNumber: text("medical_license_number"),
    platformRole: platformRoleEnum("platform_role").notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
  },
  (table) => [
    check("users_account_kind_check", sql`${table.accountKind} IN ('staff','doctor')`),
    uniqueIndex("users_email_lower_unique").on(sql`lower(${table.email})`),
    uniqueIndex("users_single_platform_admin_unique")
      .on(table.platformRole)
      .where(sql`${table.platformRole} = 'platform_admin'`),
    index("users_platform_role_idx").on(table.platformRole),
    check(
      "users_email_normalized_check",
      sql`${table.email} = lower(trim(${table.email}))`,
    ),
    check(
      "users_display_name_nonempty_check",
      sql`length(trim(${table.displayName})) > 0`,
    ),
  ],
);

export const clinics = pgTable(
  "clinics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    insuranceContracts: jsonb("insurance_contracts").$type<InsuranceContracts>().notNull().default({base:[],supplementary:[],otherBase:"",otherSupplementary:""}),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    treatmentCategory: text("treatment_category").notNull(),
    description: text("description"),
    publicPhone: text("public_phone"),
    publicAddress: text("public_address"),
    legalName: text("legal_name"),
    profileStatus: profileStatusEnum("profile_status")
      .notNull()
      .default("draft"),
    languages: jsonb("languages").$type<string[]>().notNull().default([]),
    amenities: jsonb("amenities").$type<string[]>().notNull().default([]),
    faq: jsonb("faq")
      .$type<Array<{ question: string; answer: string }>>()
      .notNull()
      .default([]),
    verifiedAttributes: jsonb("verified_attributes")
      .$type<string[]>()
      .notNull()
      .default([]),
    profileReviewReason: text("profile_review_reason"),
    status: clinicStatusEnum("status").notNull().default("pending_setup"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("clinics_slug_unique").on(table.slug),
    index("clinics_status_idx").on(table.status),
    check(
      "clinics_slug_format_check",
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    check("clinics_name_nonempty_check", sql`length(trim(${table.name})) > 0`),
  ],
);

export const clinicBranches = pgTable(
  "clinic_branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    buildingName: text("building_name"),
    buildingId: uuid("building_id").references(() => medicalBuildings.id, { onDelete: "restrict" }),
    city: text("city").notNull(),
    address: text("address").notNull(),
    timeZone: text("time_zone").notNull().default("Asia/Tehran"),
    isPublished: boolean("is_published").notNull().default(false),
    isProfileBranch: boolean("is_profile_branch").notNull().default(false),
    reviewRequired: boolean("review_required").notNull().default(false),
    reviewRevision: integer("review_revision").notNull().default(0),
    active: boolean("active").notNull().default(true),
    phone: text("phone"),
    accessibility: jsonb("accessibility")
      .$type<string[]>()
      .notNull()
      .default([]),
  },
  (table) => [
    uniqueIndex("clinic_branches_clinic_id_unique").on(
      table.clinicId,
      table.id,
    ),
    uniqueIndex("clinic_branches_profile_branch_unique")
      .on(table.clinicId)
      .where(sql`${table.isProfileBranch} = true`),
    index("clinic_branches_clinic_published_idx").on(
      table.clinicId,
      table.isPublished,
    ),
    check(
      "clinic_branches_name_nonempty_check",
      sql`length(trim(${table.name})) > 0`,
    ),
    check(
      "clinic_branches_review_revision_check",
      sql`${table.reviewRevision} >= 0`,
    ),
  ],
);
export const clinicApplications = pgTable(
  "clinic_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    insuranceContracts: jsonb("insurance_contracts").$type<InsuranceContracts>().notNull().default({base:[],supplementary:[],otherBase:"",otherSupplementary:""}),
    applicantUserId: uuid("applicant_user_id").references(() => users.id, { onDelete: "restrict" }),
    approvedClinicId: uuid("approved_clinic_id").references(() => clinics.id, { onDelete: "restrict" }),
    clinicName: text("clinic_name").notNull(),
    legalName: text("legal_name"),
    consentVersion: text("consent_version"),
    editTokenHash: text("edit_token_hash"),
    reviewReason: text("review_reason"),
    treatmentCategory: text("treatment_category").notNull(),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    requestedSlug: text("requested_slug"),
    publicAddress: text("public_address"),
    description: text("description"),
    status: clinicApplicationStatusEnum("status").notNull().default("pending"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("clinic_applications_applicant_unique").on(table.applicantUserId).where(sql`${table.applicantUserId} IS NOT NULL`),
    index("clinic_applications_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    index("clinic_applications_contact_email_idx").on(table.contactEmail),
    check(
      "clinic_applications_contact_email_normalized_check",
      sql`${table.contactEmail} = lower(trim(${table.contactEmail}))`,
    ),
    check(
      "clinic_applications_pending_review_check",
      sql`(${table.status} = 'pending' AND ${table.reviewedAt} IS NULL) OR (${table.status} <> 'pending' AND ${table.reviewedAt} IS NOT NULL)`,
    ),
  ],
);

export const applicationMedia = pgTable("application_media", {
  id: uuid("id").defaultRandom().primaryKey(),
  applicationId: uuid("application_id").notNull().references(() => clinicApplications.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").notNull().references(() => users.id),
  storageKey: text("storage_key").notNull(),
  alt: text("alt").notNull(),
  contentType: text("content_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  checksum: text("checksum").notNull(),
}, (t) => [uniqueIndex("application_media_storage_key_unique").on(t.storageKey), index("application_media_application_idx").on(t.applicationId)]);

export const clinicMemberships = pgTable(
  "clinic_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: clinicMembershipRoleEnum("role").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("clinic_memberships_clinic_user_unique").on(
      table.clinicId,
      table.userId,
    ),
    index("clinic_memberships_user_active_idx").on(table.userId, table.active),
    index("clinic_memberships_clinic_role_active_idx").on(
      table.clinicId,
      table.role,
      table.active,
    ),
  ],
);

export const staffInvites = pgTable(
  "staff_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: staffInviteRoleEnum("role").notNull(),
    approvedApplicationId: uuid("approved_application_id").references(
      () => clinicApplications.id,
      { onDelete: "restrict" },
    ),
    tokenHash: text("token_hash").notNull(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("staff_invites_token_hash_unique").on(table.tokenHash),
    uniqueIndex("staff_invites_owner_application_unique").on(
      table.approvedApplicationId,
    ),
    check(
      "staff_invites_owner_approval_check",
      sql`(${table.role} = 'owner' AND ${table.approvedApplicationId} IS NOT NULL) OR (${table.role} <> 'owner' AND ${table.approvedApplicationId} IS NULL)`,
    ),
    index("staff_invites_clinic_email_created_idx").on(
      table.clinicId,
      table.email,
      table.createdAt,
    ),
    check(
      "staff_invites_email_normalized_check",
      sql`${table.email} = lower(trim(${table.email}))`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_expiry_idx").on(table.userId, table.expiresAt),
    check(
      "sessions_expiry_after_create_check",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    clinicId: uuid("clinic_id").references(() => clinics.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, string | number | boolean | null>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_events_actor_created_idx").on(
      table.actorUserId,
      table.createdAt,
    ),
    index("audit_events_clinic_created_idx").on(
      table.clinicId,
      table.createdAt,
    ),
    index("audit_events_target_idx").on(table.targetType, table.targetId),
    check(
      "audit_events_action_nonempty_check",
      sql`length(trim(${table.action})) > 0`,
    ),
  ],
);

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    scope: text("scope").notNull(),
    keyHash: text("key_hash").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    requestCount: integer("request_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.keyHash, table.windowStart] }),
    index("auth_rate_limits_updated_idx").on(table.updatedAt),
    check(
      "auth_rate_limits_count_nonnegative_check",
      sql`${table.requestCount} >= 0`,
    ),
  ],
);

export const adminMfa = pgTable("admin_mfa", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  secretCiphertext: text("secret_ciphertext").notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }),
  lastStep: integer("last_step").notNull().default(-1),
  recoveryHashes: jsonb("recovery_hashes")
    .$type<string[]>()
    .notNull()
    .default([]),
});
export const passwordRecoveryTokens = pgTable("password_recovery_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});
export const clinicMedia = pgTable(
  "clinic_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    storageKey: text("storage_key").notNull().unique(),
    status: mediaStatusEnum("status").notNull().default("pending_review"),
    alt: text("alt").notNull(),
    decorative: boolean("decorative").notNull().default(false),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    checksum: text("checksum").notNull(),
    reviewReason: text("review_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("clinic_media_clinic_status_idx").on(table.clinicId, table.status),
    check(
      "clinic_media_size_check",
      sql`${table.byteSize} > 0 AND ${table.byteSize} <= 5242880`,
    ),
  ],
);

export const serviceStatusEnum = pgEnum("service_status", [
  "draft",
  "published",
  "paused",
  "archived",
]);
export const clinicPractitioners = pgTable(
  "clinic_practitioners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id").references(() => users.id),
    displayName: text("display_name").notNull(),
    specialty: text("specialty").notNull(),
    biography: text("biography"),
    languages: jsonb("languages").$type<string[]>().notNull().default([]),
    active: boolean("active").notNull().default(true),
    credentialVerified: boolean("credential_verified").notNull().default(false),
    identityRevision: integer("identity_revision").notNull().default(0),
  },
  (t) => [
    uniqueIndex("clinic_practitioners_clinic_id_unique").on(t.clinicId, t.id),
    uniqueIndex("clinic_practitioners_clinic_user_unique").on(
      t.clinicId,
      t.userId,
    ),
    check(
      "clinic_practitioners_name_check",
      sql`length(trim(${t.displayName})) > 0`,
    ),
    check(
      "clinic_practitioners_identity_revision_check",
      sql`${t.identityRevision} >= 0`,
    ),
  ],
);
export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    name: text("name").notNull(),
    category: text("category").notNull().default("عمومی"),
    description: text("description"),
    durationMinutes: integer("duration_minutes").notNull(),
    priceAmount: integer("price_amount"),
    currency: text("currency").notNull().default("IRR"),
    minimumNoticeMinutes: integer("minimum_notice_minutes")
      .notNull()
      .default(0),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    maximumAdvanceDays: integer("maximum_advance_days").notNull().default(90),
    bookingPolicy: text("booking_policy").notNull(),
    cancellationPolicy: text("cancellation_policy").notNull(),
    patientCancellationHours: integer("patient_cancellation_hours").notNull().default(24),
    confirmationMode: text("confirmation_mode").notNull().default("manual"),
    status: serviceStatusEnum("status").notNull().default("draft"),
  },
  (t) => [
    uniqueIndex("services_clinic_id_unique").on(t.clinicId, t.id),
    check(
      "services_bounds_check",
      sql`${t.durationMinutes} BETWEEN 5 AND 480 AND ${t.bufferMinutes} BETWEEN 0 AND 240 AND ${t.minimumNoticeMinutes} BETWEEN 0 AND 129600 AND ${t.maximumAdvanceDays} BETWEEN 1 AND 90 AND (${t.priceAmount} IS NULL OR ${t.priceAmount} >= 0)`,
    ),
    check(
      "services_text_check",
      sql`length(trim(${t.name})) > 0 AND length(trim(${t.bookingPolicy})) > 0 AND length(trim(${t.cancellationPolicy})) > 0`,
    ),
    check("services_confirmation_mode_check", sql`${t.confirmationMode} IN ('manual','immediate')`),
    check("services_patient_cancellation_hours_check", sql`${t.patientCancellationHours} BETWEEN 0 AND 720`),
  ],
);
export const practitionerBranches = pgTable(
  "practitioner_branches",
  {
    clinicId: uuid("clinic_id").notNull(),
    practitionerId: uuid("practitioner_id").notNull(),
    branchId: uuid("branch_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.clinicId, t.practitionerId, t.branchId] }),
    foreignKey({
      columns: [t.clinicId, t.practitionerId],
      foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id],
    }),
    foreignKey({
      columns: [t.clinicId, t.branchId],
      foreignColumns: [clinicBranches.clinicId, clinicBranches.id],
    }),
  ],
);
export const serviceBranches = pgTable(
  "service_branches",
  {
    clinicId: uuid("clinic_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    branchId: uuid("branch_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.clinicId, t.serviceId, t.branchId] }),
    foreignKey({
      columns: [t.clinicId, t.serviceId],
      foreignColumns: [services.clinicId, services.id],
    }),
    foreignKey({
      columns: [t.clinicId, t.branchId],
      foreignColumns: [clinicBranches.clinicId, clinicBranches.id],
    }),
  ],
);
export const servicePractitioners = pgTable(
  "service_practitioners",
  {
    clinicId: uuid("clinic_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    practitionerId: uuid("practitioner_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.clinicId, t.serviceId, t.practitionerId] }),
    foreignKey({
      columns: [t.clinicId, t.serviceId],
      foreignColumns: [services.clinicId, services.id],
    }),
    foreignKey({
      columns: [t.clinicId, t.practitionerId],
      foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id],
    }),
  ],
);
export const weeklySchedules = pgTable(
  "weekly_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    practitionerId: uuid("practitioner_id"),
    weekday: integer("weekday").notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
    breaks: jsonb("breaks")
      .$type<Array<{ startMinute: number; endMinute: number }>>()
      .notNull()
      .default([]),
    capacity: integer("capacity").notNull().default(1),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    foreignKey({
      columns: [t.clinicId, t.branchId],
      foreignColumns: [clinicBranches.clinicId, clinicBranches.id],
    }),
    foreignKey({
      columns: [t.clinicId, t.practitionerId],
      foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id],
    }),
    index("weekly_schedules_scope_idx").on(
      t.clinicId,
      t.branchId,
      t.practitionerId,
    ),
    check(
      "weekly_schedules_bounds_check",
      sql`${t.weekday} BETWEEN 0 AND 6 AND ${t.startMinute} BETWEEN 0 AND 1439 AND ${t.endMinute} > ${t.startMinute} AND ${t.endMinute} <= 2880 AND ${t.endMinute} - ${t.startMinute} <= 1440 AND ${t.capacity} = 1`,
    ),
  ],
);
export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    practitionerId: uuid("practitioner_id"),
    kind: text("kind").notNull(),
    from: timestamp("from_at", { withTimezone: true }).notNull(),
    through: timestamp("through_at", { withTimezone: true }).notNull(),
    reason: text("reason").notNull(),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    foreignKey({
      columns: [t.clinicId, t.branchId],
      foreignColumns: [clinicBranches.clinicId, clinicBranches.id],
    }),
    foreignKey({
      columns: [t.clinicId, t.practitionerId],
      foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id],
    }),
    index("schedule_exceptions_scope_time_idx").on(
      t.clinicId,
      t.branchId,
      t.from,
      t.through,
    ),
    check(
      "schedule_exceptions_bounds_check",
      sql`${t.through} > ${t.from} AND ${t.kind} IN ('closed','leave','block') AND length(trim(${t.reason})) > 0 AND (${t.kind} <> 'leave' OR ${t.practitionerId} IS NOT NULL)`,
    ),
  ],
);

export const appointmentStatusEnum = pgEnum("appointment_status", [
  "pending_confirmation", "confirmed", "arrived", "completed",
  "cancelled_by_patient", "cancelled_by_clinic", "no_show", "expired",
]);
export const appointmentRequestStatusEnum = pgEnum("appointment_request_status", [
  "new", "contacted", "slot_proposed", "converted", "closed",
]);
export const patientIdentities = pgTable("patient_identities", {
  id: uuid("id").defaultRandom().primaryKey(),
  // A Google identity can browse its empty workspace before verifying a phone.
  phoneCiphertext: text("phone_ciphertext"),
  phoneLookupHash: text("phone_lookup_hash").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
},t=>[check("patient_phone_pair_check",sql`(${t.phoneCiphertext} IS NULL) = (${t.phoneLookupHash} IS NULL)`)]);
export const patientSessions = pgTable("patient_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  patientId: uuid("patient_id").notNull().references(() => patientIdentities.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("patient_sessions_patient_expiry_idx").on(t.patientId, t.expiresAt)]);
export const otpChallenges = pgTable("otp_challenges", {
  id: uuid("id").defaultRandom().primaryKey(),
  phoneLookupHash: text("phone_lookup_hash").notNull(),
  purpose: text("purpose").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("otp_challenges_phone_purpose_created_idx").on(t.phoneLookupHash, t.purpose, t.createdAt), check("otp_challenges_attempts_check", sql`${t.attempts} BETWEEN 0 AND 5`), check("otp_challenges_purpose_check", sql`${t.purpose} IN ('booking','login','request_status')`)]);
export const appointments = pgTable("appointments", {
  id: uuid("id").defaultRandom().primaryKey(),
  insurance: jsonb("insurance").$type<PatientInsurance | null>(),
  clinicId: uuid("clinic_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  practitionerId: uuid("practitioner_id").notNull(),
  serviceId: uuid("service_id").notNull(),
  patientId: uuid("patient_id").notNull().references(() => patientIdentities.id, { onDelete: "restrict" }),
  patientLookupHash: text("patient_lookup_hash").notNull(),
  tehranDate: text("tehran_date").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  timeZone: text("time_zone").notNull(),
  status: appointmentStatusEnum("status").notNull(),
  idempotencyHash: text("idempotency_hash").notNull().unique(),
  bookingPolicySnapshot: text("booking_policy_snapshot").notNull(),
  cancellationPolicySnapshot: text("cancellation_policy_snapshot").notNull(),
  patientCancellationHours: integer("patient_cancellation_hours").notNull().default(24),
  consentVersion: text("consent_version").notNull(),
  referenceCode: text("reference_code").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ columns: [t.clinicId, t.branchId], foreignColumns: [clinicBranches.clinicId, clinicBranches.id] }),
  foreignKey({ columns: [t.clinicId, t.practitionerId], foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id] }),
  foreignKey({ columns: [t.clinicId, t.serviceId], foreignColumns: [services.clinicId, services.id] }),
  uniqueIndex("appointments_patient_tehran_date_unique").on(t.patientLookupHash, t.tehranDate),
  index("appointments_clinic_branch_start_idx").on(t.clinicId, t.branchId, t.startsAt),
  index("appointments_patient_start_idx").on(t.patientId, t.startsAt),
  uniqueIndex("appointments_clinic_id_patient_unique").on(t.clinicId, t.id, t.patientId),
  check("appointments_time_bounds_check", sql`${t.endsAt} > ${t.startsAt} AND ${t.tehranDate} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
  check("appointments_cancellation_hours_check", sql`${t.patientCancellationHours} BETWEEN 0 AND 720`),
]);
export const appointmentRequests = pgTable("appointment_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  insurance: jsonb("insurance").$type<PatientInsurance | null>(),
  clinicId: uuid("clinic_id").notNull(),
  branchId: uuid("branch_id").notNull(),
  serviceId: uuid("service_id"),
  proposedPractitionerId: uuid("proposed_practitioner_id"),
  proposedStartsAt: timestamp("proposed_starts_at", { withTimezone: true }),
  patientId: uuid("patient_id").references(() => patientIdentities.id, { onDelete: "set null" }),
  phoneCiphertext: text("phone_ciphertext").notNull(),
  phoneLookupHash: text("phone_lookup_hash").notNull(),
  preferredTimes: jsonb("preferred_times").$type<string[]>().notNull(),
  contactMethod: text("contact_method").notNull().default("phone"),
  status: appointmentRequestStatusEnum("status").notNull().default("new"),
  privacyConsent: boolean("privacy_consent").notNull(),
  consentVersion: text("consent_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ columns: [t.clinicId, t.branchId], foreignColumns: [clinicBranches.clinicId, clinicBranches.id] }),
  foreignKey({ columns: [t.clinicId, t.serviceId], foreignColumns: [services.clinicId, services.id] }),
  foreignKey({ columns: [t.clinicId, t.proposedPractitionerId], foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id] }),
  index("appointment_requests_clinic_status_idx").on(t.clinicId, t.status, t.createdAt),
  index("appointment_requests_patient_idx").on(t.patientId, t.createdAt),
  check("appointment_requests_consent_check", sql`${t.privacyConsent} = true AND ${t.contactMethod} IN ('phone','sms')`),
]);
export const appointmentStatusHistory = pgTable("appointment_status_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  appointmentId: uuid("appointment_id").notNull().references(() => appointments.id, { onDelete: "cascade" }),
  fromStatus: appointmentStatusEnum("from_status"),
  toStatus: appointmentStatusEnum("to_status").notNull(),
  actorPatientId: uuid("actor_patient_id").references(() => patientIdentities.id, { onDelete: "set null" }),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clinicalNotes = pgTable("clinical_notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  clinicId: uuid("clinic_id").notNull(),
  patientId: uuid("patient_id").notNull().references(() => patientIdentities.id, { onDelete: "restrict" }),
  appointmentId: uuid("appointment_id").notNull().references(() => appointments.id, { onDelete: "restrict" }),
  practitionerId: uuid("practitioner_id").notNull().references(() => clinicPractitioners.id, { onDelete: "restrict" }),
  specialty: text("specialty").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ columns: [t.clinicId, t.practitionerId], foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id] }),
  foreignKey({ columns: [t.clinicId, t.appointmentId, t.patientId], foreignColumns: [appointments.clinicId, appointments.id, appointments.patientId] }),
  index("clinical_notes_patient_clinic_idx").on(t.patientId, t.clinicId, t.createdAt),
  index("clinical_notes_appointment_idx").on(t.appointmentId),
  check("clinical_notes_specialty_nonempty_check", sql`length(trim(${t.specialty})) > 0`),
]);

export const clinicalNoteRevisions = pgTable("clinical_note_revisions", {
  id: uuid("id").defaultRandom().primaryKey(),
  noteId: uuid("note_id").notNull().references(() => clinicalNotes.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(),
  contentCiphertext: text("content_ciphertext").notNull(),
  actorUserId: uuid("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("clinical_note_revisions_note_revision_unique").on(t.noteId, t.revision),
  check("clinical_note_revisions_revision_positive_check", sql`${t.revision} > 0`),
]);

export const dentalCharts = pgTable("dental_charts", {
  id: uuid("id").defaultRandom().primaryKey(),
  clinicId: uuid("clinic_id").notNull(),
  patientId: uuid("patient_id").notNull().references(() => patientIdentities.id, { onDelete: "restrict" }),
  appointmentId: uuid("appointment_id").notNull().references(() => appointments.id, { onDelete: "restrict" }),
  practitionerId: uuid("practitioner_id").notNull().references(() => clinicPractitioners.id, { onDelete: "restrict" }),
  specialty: text("specialty").notNull().default("دندان‌پزشکی"),
  chartCiphertext: text("chart_ciphertext").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ columns: [t.clinicId, t.practitionerId], foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id] }),
  foreignKey({ columns: [t.clinicId, t.appointmentId, t.patientId], foreignColumns: [appointments.clinicId, appointments.id, appointments.patientId] }),
  uniqueIndex("dental_charts_clinic_patient_unique").on(t.clinicId, t.patientId),
  check("dental_charts_specialty_check", sql`${t.specialty} = 'دندان‌پزشکی'`),
]);

export const assistantConfirmations = pgTable("assistant_confirmations", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  actorUserId: uuid("actor_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id").notNull().references(() => clinics.id, { onDelete: "cascade" }),
  role: clinicMembershipRoleEnum("role").notNull(),
  payloadHash: text("payload_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("assistant_confirmations_actor_clinic_idx").on(t.actorUserId, t.clinicId, t.expiresAt)]);

export const clinicPatientProfiles = pgTable("clinic_patient_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  clinicId: uuid("clinic_id").notNull().references(() => clinics.id, { onDelete: "restrict" }),
  patientId: uuid("patient_id").notNull().references(() => patientIdentities.id, { onDelete: "restrict" }),
  code: text("code").notNull(),
  profileCiphertext: text("profile_ciphertext").notNull(),
  status: text("status").notNull().default("active"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("clinic_patient_profiles_tenant_patient_unique").on(t.clinicId, t.patientId), uniqueIndex("clinic_patient_profiles_tenant_code_unique").on(t.clinicId, t.code), check("clinic_patient_profiles_status_check", sql`${t.status} IN ('active','inactive')`)]);

export const dentalTreatments = pgTable("dental_treatments", {
  id: uuid("id").defaultRandom().primaryKey(),
  clinicId: uuid("clinic_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  appointmentId: uuid("appointment_id").notNull(),
  practitionerId: uuid("practitioner_id").notNull(),
  toothRef: integer("tooth_ref"),
  contentCiphertext: text("content_ciphertext").notNull(),
  performedAt: timestamp("performed_at", { withTimezone: true }).notNull().defaultNow(),
  deliveryStatus: text("delivery_status").notNull().default("pending"),
  deliveryAttempts: integer("delivery_attempts").notNull().default(0),
}, (t) => [foreignKey({ columns: [t.clinicId, t.appointmentId, t.patientId], foreignColumns: [appointments.clinicId, appointments.id, appointments.patientId] }), foreignKey({ columns: [t.clinicId, t.practitionerId], foreignColumns: [clinicPractitioners.clinicId, clinicPractitioners.id] }), index("dental_treatments_tenant_patient_idx").on(t.clinicId, t.patientId, t.performedAt), check("dental_treatments_tooth_check", sql`${t.toothRef} IS NULL OR (${t.toothRef} BETWEEN 11 AND 48 AND ${t.toothRef} % 10 BETWEEN 1 AND 8)`), check("dental_treatments_delivery_check", sql`${t.deliveryStatus} IN ('pending','sent','unconfigured','failed') AND ${t.deliveryAttempts} >= 0`)]);

export const googleAccounts = pgTable("google_accounts", {
  subject: text("subject").primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "restrict" }),
  patientId: uuid("patient_id").references(() => patientIdentities.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("google_accounts_identity_check", sql`${t.userId} IS NOT NULL OR ${t.patientId} IS NOT NULL`)]);

export const googleAttempts = pgTable("google_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  stateHash: text("state_hash").notNull().unique(),
  browserHash: text("browser_hash").notNull(),
  nonce: text("nonce").notNull(),
  verifierCiphertext: text("verifier_ciphertext").notNull(),
  role: text("role").notNull(),
  origin: text("origin").notNull(),
  linkUserId: uuid("link_user_id").references(() => users.id, { onDelete: "restrict" }),
  linkSessionId: uuid("link_session_id").references(() => sessions.id, { onDelete: "restrict" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
}, t => [check("google_attempts_role_check", sql`${t.role} IN ('doctor','receptionist','patient','platform_admin')`), index("google_attempts_expiry_idx").on(t.expiresAt)]);

export const googlePending = pgTable("google_pending", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  subject: text("subject").notNull(),
  email: text("email").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull(),
  origin: text("origin").notNull(),
  linkUserId: uuid("link_user_id").references(() => users.id, { onDelete: "restrict" }),
  linkSessionId: uuid("link_session_id").references(() => sessions.id, { onDelete: "restrict" }),
  phoneLookupHash: text("phone_lookup_hash"),
  phoneCiphertext: text("phone_ciphertext"),
  codeHash: text("code_hash"),
  codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }),
  codeAttempts: integer("code_attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
}, t => [check("google_pending_role_check", sql`${t.role} IN ('doctor','receptionist','patient','platform_admin')`), index("google_pending_expiry_idx").on(t.expiresAt)]);

export const staffVerifiedPhones = pgTable("staff_verified_phones", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "restrict" }),
  phoneLookupHash: text("phone_lookup_hash").notNull().unique(),
  phoneCiphertext: text("phone_ciphertext").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});

export const staffPhoneChallenges=pgTable('staff_phone_challenges',{
 userId:uuid('user_id').primaryKey().references(()=>users.id,{onDelete:'cascade'}),
 sessionId:uuid('session_id').notNull().references(()=>sessions.id,{onDelete:'cascade'}),
 phoneLookupHash:text('phone_lookup_hash').notNull(),phoneCiphertext:text('phone_ciphertext').notNull(),
 codeHash:text('code_hash').notNull(),attempts:integer('attempts').notNull().default(0),
 expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
},t=>[check('staff_phone_attempts_check',sql`${t.attempts} BETWEEN 0 AND 5`)]);

export const schema = {
  staffPhoneChallenges,
  googleAccounts,
  googleAttempts,
  googlePending,
  staffVerifiedPhones,
  assistantProviderWindows,
  assistantProviderOperations,
  medicalBuildings,
  clinicPatientProfiles,
  dentalTreatments,
  clinicPractitioners,
  services,
  practitionerBranches,
  serviceBranches,
  servicePractitioners,
  weeklySchedules,
  scheduleExceptions,
  patientIdentities,
  patientSessions,
  otpChallenges,
  appointments,
  appointmentRequests,
  appointmentStatusHistory,
  clinicalNotes,
  clinicalNoteRevisions,
  dentalCharts,
  assistantConfirmations,
  adminMfa,
  passwordRecoveryTokens,
  clinicMedia,
  users,
  clinics,
  clinicBranches,
  clinicApplications,
  clinicMemberships,
  staffInvites,
  sessions,
  auditEvents,
  authRateLimits,
};

export type ClinicMembershipRole =
  (typeof clinicMembershipRoleEnum.enumValues)[number];
export type StaffInviteRole = (typeof staffInviteRoleEnum.enumValues)[number];
export type PlatformRole = (typeof platformRoleEnum.enumValues)[number];
