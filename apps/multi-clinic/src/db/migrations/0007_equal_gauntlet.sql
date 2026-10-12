ALTER TABLE "clinic_branches" ADD COLUMN "review_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD COLUMN "review_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinic_practitioners" ADD COLUMN "identity_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD CONSTRAINT "clinic_branches_review_revision_check" CHECK ("clinic_branches"."review_revision" >= 0);--> statement-breakpoint
ALTER TABLE "clinic_practitioners" ADD CONSTRAINT "clinic_practitioners_identity_revision_check" CHECK ("clinic_practitioners"."identity_revision" >= 0);