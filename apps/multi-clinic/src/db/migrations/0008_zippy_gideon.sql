CREATE TYPE "public"."appointment_request_status" AS ENUM('new', 'contacted', 'slot_proposed', 'converted', 'closed');--> statement-breakpoint
CREATE TYPE "public"."appointment_status" AS ENUM('pending_confirmation', 'confirmed', 'arrived', 'completed', 'cancelled_by_patient', 'cancelled_by_clinic', 'no_show', 'expired');--> statement-breakpoint
CREATE TABLE "appointment_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"service_id" uuid,
	"patient_id" uuid,
	"phone_ciphertext" text NOT NULL,
	"phone_lookup_hash" text NOT NULL,
	"preferred_times" jsonb NOT NULL,
	"contact_method" text DEFAULT 'phone' NOT NULL,
	"status" "appointment_request_status" DEFAULT 'new' NOT NULL,
	"privacy_consent" boolean NOT NULL,
	"consent_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointment_requests_consent_check" CHECK ("appointment_requests"."privacy_consent" = true AND "appointment_requests"."contact_method" IN ('phone','sms'))
);
--> statement-breakpoint
CREATE TABLE "appointment_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"from_status" "appointment_status",
	"to_status" "appointment_status" NOT NULL,
	"actor_patient_id" uuid,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"patient_lookup_hash" text NOT NULL,
	"tehran_date" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"time_zone" text NOT NULL,
	"status" "appointment_status" NOT NULL,
	"idempotency_hash" text NOT NULL,
	"booking_policy_snapshot" text NOT NULL,
	"cancellation_policy_snapshot" text NOT NULL,
	"consent_version" text NOT NULL,
	"reference_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_idempotency_hash_unique" UNIQUE("idempotency_hash"),
	CONSTRAINT "appointments_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "appointments_time_bounds_check" CHECK ("appointments"."ends_at" > "appointments"."starts_at" AND "appointments"."tehran_date" ~ '^\d{4}-\d{2}-\d{2}$')
);
--> statement-breakpoint
CREATE TABLE "otp_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_lookup_hash" text NOT NULL,
	"purpose" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "otp_challenges_attempts_check" CHECK ("otp_challenges"."attempts" BETWEEN 0 AND 5),
	CONSTRAINT "otp_challenges_purpose_check" CHECK ("otp_challenges"."purpose" IN ('booking','login','request_status'))
);
--> statement-breakpoint
CREATE TABLE "patient_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_ciphertext" text NOT NULL,
	"phone_lookup_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled_at" timestamp with time zone,
	CONSTRAINT "patient_identities_phone_lookup_hash_unique" UNIQUE("phone_lookup_hash")
);
--> statement-breakpoint
CREATE TABLE "patient_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"patient_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patient_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "appointment_requests" ADD CONSTRAINT "appointment_requests_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_requests" ADD CONSTRAINT "appointment_requests_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_requests" ADD CONSTRAINT "appointment_requests_clinic_id_service_id_services_clinic_id_id_fk" FOREIGN KEY ("clinic_id","service_id") REFERENCES "public"."services"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_actor_patient_id_patient_identities_id_fk" FOREIGN KEY ("actor_patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_service_id_services_clinic_id_id_fk" FOREIGN KEY ("clinic_id","service_id") REFERENCES "public"."services"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_sessions" ADD CONSTRAINT "patient_sessions_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointment_requests_clinic_status_idx" ON "appointment_requests" USING btree ("clinic_id","status","created_at");--> statement-breakpoint
CREATE INDEX "appointment_requests_patient_idx" ON "appointment_requests" USING btree ("patient_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_patient_tehran_date_unique" ON "appointments" USING btree ("patient_lookup_hash","tehran_date");--> statement-breakpoint
CREATE INDEX "appointments_clinic_branch_start_idx" ON "appointments" USING btree ("clinic_id","branch_id","starts_at");--> statement-breakpoint
CREATE INDEX "appointments_patient_start_idx" ON "appointments" USING btree ("patient_id","starts_at");--> statement-breakpoint
CREATE INDEX "otp_challenges_phone_purpose_created_idx" ON "otp_challenges" USING btree ("phone_lookup_hash","purpose","created_at");--> statement-breakpoint
CREATE INDEX "patient_sessions_patient_expiry_idx" ON "patient_sessions" USING btree ("patient_id","expires_at");