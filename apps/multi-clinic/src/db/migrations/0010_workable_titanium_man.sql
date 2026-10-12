ALTER TABLE "appointments" ADD COLUMN "patient_cancellation_hours" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "patient_cancellation_hours" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_cancellation_hours_check" CHECK ("appointments"."patient_cancellation_hours" BETWEEN 0 AND 720);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_patient_cancellation_hours_check" CHECK ("services"."patient_cancellation_hours" BETWEEN 0 AND 720);