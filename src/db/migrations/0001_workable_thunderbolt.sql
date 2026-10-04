CREATE TABLE "doctor_schedule_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"doctor_id" integer NOT NULL,
	"default_start_time" time DEFAULT '10:00' NOT NULL,
	"slot_duration_minutes" integer DEFAULT 90 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_schedule_settings_duration_check" CHECK ("doctor_schedule_settings"."slot_duration_minutes" BETWEEN 15 AND 480)
);
--> statement-breakpoint
CREATE TABLE "doctor_time_off" (
	"id" serial PRIMARY KEY NOT NULL,
	"doctor_id" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"reason" varchar(255),
	CONSTRAINT "doctor_time_off_range_check" CHECK ("doctor_time_off"."ends_at" > "doctor_time_off"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "doctor_weekly_absences" (
	"id" serial PRIMARY KEY NOT NULL,
	"doctor_id" integer NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	CONSTRAINT "doctor_weekly_absences_day_check" CHECK ("doctor_weekly_absences"."day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "doctor_weekly_absences_time_check" CHECK ("doctor_weekly_absences"."end_time" > "doctor_weekly_absences"."start_time")
);
--> statement-breakpoint
CREATE TABLE "doctor_working_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"doctor_id" integer NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" time DEFAULT '10:00' NOT NULL,
	"end_time" time NOT NULL,
	CONSTRAINT "doctor_working_days_day_check" CHECK ("doctor_working_days"."day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "doctor_working_days_time_check" CHECK ("doctor_working_days"."end_time" > "doctor_working_days"."start_time")
);
--> statement-breakpoint
CREATE TABLE "patient_access_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_id" integer NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"purpose" varchar(32) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_by_user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patient_access_tokens_purpose_check" CHECK ("patient_access_tokens"."purpose" IN ('activation', 'portal_access'))
);
--> statement-breakpoint
CREATE TABLE "patient_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_id" integer NOT NULL,
	"password_hash" text,
	"activated_at" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "patient_account_id" integer;--> statement-breakpoint
ALTER TABLE "doctor_schedule_settings" ADD CONSTRAINT "doctor_schedule_settings_doctor_id_users_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_time_off" ADD CONSTRAINT "doctor_time_off_doctor_id_users_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_weekly_absences" ADD CONSTRAINT "doctor_weekly_absences_doctor_id_users_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_working_days" ADD CONSTRAINT "doctor_working_days_doctor_id_users_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_access_tokens" ADD CONSTRAINT "patient_access_tokens_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_access_tokens" ADD CONSTRAINT "patient_access_tokens_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_accounts" ADD CONSTRAINT "patient_accounts_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_schedule_settings_doctor_unique" ON "doctor_schedule_settings" USING btree ("doctor_id");--> statement-breakpoint
CREATE INDEX "doctor_time_off_doctor_range_idx" ON "doctor_time_off" USING btree ("doctor_id","starts_at","ends_at");--> statement-breakpoint
CREATE INDEX "doctor_weekly_absences_doctor_day_idx" ON "doctor_weekly_absences" USING btree ("doctor_id","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_working_days_doctor_day_unique" ON "doctor_working_days" USING btree ("doctor_id","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_access_tokens_hash_unique" ON "patient_access_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "patient_access_tokens_patient_purpose_idx" ON "patient_access_tokens" USING btree ("patient_id","purpose","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_accounts_patient_unique" ON "patient_accounts" USING btree ("patient_id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_patient_account_id_patient_accounts_id_fk" FOREIGN KEY ("patient_account_id") REFERENCES "public"."patient_accounts"("id") ON DELETE set null ON UPDATE no action;