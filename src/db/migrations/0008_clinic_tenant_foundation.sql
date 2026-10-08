CREATE TYPE "public"."clinic_invitation_role" AS ENUM('doctor', 'receptionist');--> statement-breakpoint
CREATE TYPE "public"."clinic_membership_role" AS ENUM('owner', 'doctor', 'receptionist');--> statement-breakpoint
CREATE TYPE "public"."clinic_membership_status" AS ENUM('active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."clinic_status" AS ENUM('pending', 'active', 'suspended', 'closed');--> statement-breakpoint
CREATE TYPE "public"."platform_role" AS ENUM('super_admin');--> statement-breakpoint
CREATE TABLE "clinic_invitations" (
	"id" serial PRIMARY KEY NOT NULL,
	"clinic_id" integer NOT NULL,
	"email_normalized" varchar(255) NOT NULL,
	"role" "clinic_invitation_role" NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"invited_by_user_id" integer NOT NULL,
	"accepted_by_user_id" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_invitations_role_check" CHECK ("clinic_invitations"."role" IN ('doctor', 'receptionist'))
);
--> statement-breakpoint
CREATE TABLE "clinic_memberships" (
	"id" serial PRIMARY KEY NOT NULL,
	"clinic_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"role" "clinic_membership_role" NOT NULL,
	"status" "clinic_membership_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_memberships_role_check" CHECK ("clinic_memberships"."role" IN ('owner', 'doctor', 'receptionist'))
);
--> statement-breakpoint
CREATE TABLE "clinics" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(160) NOT NULL,
	"status" "clinic_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinics_slug_format_check" CHECK ("clinics"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "patient_identities" (
	"id" serial PRIMARY KEY NOT NULL,
	"first_name" varchar(80) NOT NULL,
	"last_name" varchar(80) NOT NULL,
	"date_of_birth" timestamp with time zone,
	"gender" varchar(20),
	"phone" varchar(40) NOT NULL,
	"email" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_role_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"role" "platform_role" NOT NULL,
	"granted_by_user_id" integer,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "assistant_action_confirmations" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "doctor_schedule_settings" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "doctor_time_off" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "doctor_weekly_absences" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "doctor_working_days" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "medical_histories" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patient_access_tokens" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patient_accounts" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patient_booking_quotas" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patient_sessions" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "patient_identity_id" integer;--> statement-breakpoint
ALTER TABLE "public_booking_grants" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "public_otp_challenges" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "tooth_records" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "treatment_records" ADD COLUMN "clinic_id" integer;--> statement-breakpoint
ALTER TABLE "clinic_invitations" ADD CONSTRAINT "clinic_invitations_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_invitations" ADD CONSTRAINT "clinic_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_invitations" ADD CONSTRAINT "clinic_invitations_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_memberships" ADD CONSTRAINT "clinic_memberships_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_memberships" ADD CONSTRAINT "clinic_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_role_grants" ADD CONSTRAINT "platform_role_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_role_grants" ADD CONSTRAINT "platform_role_grants_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_invitations_token_hash_unique" ON "clinic_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "clinic_invitations_clinic_email_idx" ON "clinic_invitations" USING btree ("clinic_id","email_normalized","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_memberships_clinic_user_unique" ON "clinic_memberships" USING btree ("clinic_id","user_id");--> statement-breakpoint
CREATE INDEX "clinic_memberships_user_status_idx" ON "clinic_memberships" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "clinics_slug_unique" ON "clinics" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_role_grants_user_role_unique" ON "platform_role_grants" USING btree ("user_id","role");--> statement-breakpoint
CREATE INDEX "platform_role_grants_active_role_idx" ON "platform_role_grants" USING btree ("role","revoked_at");--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_action_confirmations" ADD CONSTRAINT "assistant_action_confirmations_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_schedule_settings" ADD CONSTRAINT "doctor_schedule_settings_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_time_off" ADD CONSTRAINT "doctor_time_off_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_weekly_absences" ADD CONSTRAINT "doctor_weekly_absences_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_working_days" ADD CONSTRAINT "doctor_working_days_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_histories" ADD CONSTRAINT "medical_histories_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_access_tokens" ADD CONSTRAINT "patient_access_tokens_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_accounts" ADD CONSTRAINT "patient_accounts_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_booking_quotas" ADD CONSTRAINT "patient_booking_quotas_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_sessions" ADD CONSTRAINT "patient_sessions_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_patient_identity_id_patient_identities_id_fk" FOREIGN KEY ("patient_identity_id") REFERENCES "public"."patient_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_booking_grants" ADD CONSTRAINT "public_booking_grants_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_otp_challenges" ADD CONSTRAINT "public_otp_challenges_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tooth_records" ADD CONSTRAINT "tooth_records_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treatment_records" ADD CONSTRAINT "treatment_records_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;