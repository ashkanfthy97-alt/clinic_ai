CREATE TABLE "application_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"alt" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"checksum" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "applicant_user_id" uuid;--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "approved_clinic_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "account_kind" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "medical_license_number" text;--> statement-breakpoint
ALTER TABLE "application_media" ADD CONSTRAINT "application_media_application_id_clinic_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."clinic_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_media" ADD CONSTRAINT "application_media_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "application_media_storage_key_unique" ON "application_media" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "application_media_application_idx" ON "application_media" USING btree ("application_id");--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD CONSTRAINT "clinic_applications_applicant_user_id_users_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD CONSTRAINT "clinic_applications_approved_clinic_id_clinics_id_fk" FOREIGN KEY ("approved_clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_applications_applicant_unique" ON "clinic_applications" USING btree ("applicant_user_id") WHERE "clinic_applications"."applicant_user_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_account_kind_check" CHECK ("users"."account_kind" IN ('staff','doctor'));