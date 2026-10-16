ALTER TABLE clinics ADD COLUMN insurance_contracts jsonb NOT NULL DEFAULT '{"base":[],"supplementary":[],"otherBase":"","otherSupplementary":""}'::jsonb;
--> statement-breakpoint
ALTER TABLE clinic_applications ADD COLUMN insurance_contracts jsonb NOT NULL DEFAULT '{"base":[],"supplementary":[],"otherBase":"","otherSupplementary":""}'::jsonb;
--> statement-breakpoint
ALTER TABLE appointments ADD COLUMN insurance jsonb;
--> statement-breakpoint
ALTER TABLE appointment_requests ADD COLUMN insurance jsonb;
