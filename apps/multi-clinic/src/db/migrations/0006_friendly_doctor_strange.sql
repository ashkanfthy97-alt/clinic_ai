CREATE TYPE "public"."service_status" AS ENUM('draft', 'published', 'paused', 'archived');--> statement-breakpoint
ALTER TYPE "public"."clinic_membership_role" ADD VALUE 'manager' BEFORE 'doctor';--> statement-breakpoint
ALTER TYPE "public"."staff_invite_role" ADD VALUE 'manager' BEFORE 'doctor';--> statement-breakpoint
CREATE TABLE "clinic_practitioners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"user_id" uuid,
	"display_name" text NOT NULL,
	"specialty" text NOT NULL,
	"biography" text,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"credential_verified" boolean DEFAULT false NOT NULL,
	CONSTRAINT "clinic_practitioners_name_check" CHECK (length(trim("clinic_practitioners"."display_name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "practitioner_branches" (
	"clinic_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	CONSTRAINT "practitioner_branches_clinic_id_practitioner_id_branch_id_pk" PRIMARY KEY("clinic_id","practitioner_id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "schedule_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"practitioner_id" uuid,
	"kind" text NOT NULL,
	"from_at" timestamp with time zone NOT NULL,
	"through_at" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "schedule_exceptions_bounds_check" CHECK ("schedule_exceptions"."through_at" > "schedule_exceptions"."from_at" AND "schedule_exceptions"."kind" IN ('closed','leave','block') AND length(trim("schedule_exceptions"."reason")) > 0 AND ("schedule_exceptions"."kind" <> 'leave' OR "schedule_exceptions"."practitioner_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "service_branches" (
	"clinic_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	CONSTRAINT "service_branches_clinic_id_service_id_branch_id_pk" PRIMARY KEY("clinic_id","service_id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "service_practitioners" (
	"clinic_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	CONSTRAINT "service_practitioners_clinic_id_service_id_practitioner_id_pk" PRIMARY KEY("clinic_id","service_id","practitioner_id")
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'عمومی' NOT NULL,
	"description" text,
	"duration_minutes" integer NOT NULL,
	"price_amount" integer,
	"currency" text DEFAULT 'IRR' NOT NULL,
	"minimum_notice_minutes" integer DEFAULT 0 NOT NULL,
	"buffer_minutes" integer DEFAULT 0 NOT NULL,
	"maximum_advance_days" integer DEFAULT 90 NOT NULL,
	"booking_policy" text NOT NULL,
	"cancellation_policy" text NOT NULL,
	"status" "service_status" DEFAULT 'draft' NOT NULL,
	CONSTRAINT "services_bounds_check" CHECK ("services"."duration_minutes" BETWEEN 5 AND 480 AND "services"."buffer_minutes" BETWEEN 0 AND 240 AND "services"."minimum_notice_minutes" BETWEEN 0 AND 129600 AND "services"."maximum_advance_days" BETWEEN 1 AND 90 AND ("services"."price_amount" IS NULL OR "services"."price_amount" >= 0)),
	CONSTRAINT "services_text_check" CHECK (length(trim("services"."name")) > 0 AND length(trim("services"."booking_policy")) > 0 AND length(trim("services"."cancellation_policy")) > 0)
);
--> statement-breakpoint
CREATE TABLE "weekly_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"practitioner_id" uuid,
	"weekday" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"breaks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"capacity" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "weekly_schedules_bounds_check" CHECK ("weekly_schedules"."weekday" BETWEEN 0 AND 6 AND "weekly_schedules"."start_minute" BETWEEN 0 AND 1439 AND "weekly_schedules"."end_minute" > "weekly_schedules"."start_minute" AND "weekly_schedules"."end_minute" <= 2880 AND "weekly_schedules"."end_minute" - "weekly_schedules"."start_minute" <= 1440 AND "weekly_schedules"."capacity" = 1)
);
--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD COLUMN "accessibility" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_practitioners_clinic_id_unique" ON "clinic_practitioners" USING btree ("clinic_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "services_clinic_id_unique" ON "services" USING btree ("clinic_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_branches_clinic_id_unique" ON "clinic_branches" USING btree ("clinic_id","id");--> statement-breakpoint
ALTER TABLE "clinic_practitioners" ADD CONSTRAINT "clinic_practitioners_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_practitioners" ADD CONSTRAINT "clinic_practitioners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practitioner_branches" ADD CONSTRAINT "practitioner_branches_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practitioner_branches" ADD CONSTRAINT "practitioner_branches_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_branches" ADD CONSTRAINT "service_branches_clinic_id_service_id_services_clinic_id_id_fk" FOREIGN KEY ("clinic_id","service_id") REFERENCES "public"."services"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_branches" ADD CONSTRAINT "service_branches_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_practitioners" ADD CONSTRAINT "service_practitioners_clinic_id_service_id_services_clinic_id_id_fk" FOREIGN KEY ("clinic_id","service_id") REFERENCES "public"."services"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_practitioners" ADD CONSTRAINT "service_practitioners_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_schedules" ADD CONSTRAINT "weekly_schedules_clinic_id_branch_id_clinic_branches_clinic_id_id_fk" FOREIGN KEY ("clinic_id","branch_id") REFERENCES "public"."clinic_branches"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_schedules" ADD CONSTRAINT "weekly_schedules_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_practitioners_clinic_user_unique" ON "clinic_practitioners" USING btree ("clinic_id","user_id");--> statement-breakpoint
CREATE INDEX "schedule_exceptions_scope_time_idx" ON "schedule_exceptions" USING btree ("clinic_id","branch_id","from_at","through_at");--> statement-breakpoint
--> statement-breakpoint
CREATE INDEX "weekly_schedules_scope_idx" ON "weekly_schedules" USING btree ("clinic_id","branch_id","practitioner_id");--> statement-breakpoint
