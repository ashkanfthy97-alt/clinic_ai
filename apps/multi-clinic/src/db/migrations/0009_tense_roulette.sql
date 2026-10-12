ALTER TABLE "appointment_requests" ADD COLUMN "proposed_practitioner_id" uuid;--> statement-breakpoint
ALTER TABLE "appointment_requests" ADD COLUMN "proposed_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "confirmation_mode" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointment_requests" ADD CONSTRAINT "appointment_requests_clinic_id_proposed_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","proposed_practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_confirmation_mode_check" CHECK ("services"."confirmation_mode" IN ('manual','immediate'));