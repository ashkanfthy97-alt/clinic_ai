-- Replace enums rather than ADD VALUE: Drizzle migrates in one transaction,
-- and PostgreSQL cannot use newly added enum labels before that transaction commits.
ALTER TYPE "public"."clinic_status" RENAME TO "clinic_status_previous";--> statement-breakpoint
CREATE TYPE "public"."clinic_status" AS ENUM ('pending_setup', 'active', 'suspended');--> statement-breakpoint
ALTER TABLE "clinics" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "clinics" ALTER COLUMN "status" TYPE "public"."clinic_status" USING "status"::text::"public"."clinic_status";--> statement-breakpoint
DROP TYPE "public"."clinic_status_previous";--> statement-breakpoint
ALTER TYPE "public"."staff_invite_role" RENAME TO "staff_invite_role_previous";--> statement-breakpoint
CREATE TYPE "public"."staff_invite_role" AS ENUM ('owner', 'doctor', 'receptionist');--> statement-breakpoint
ALTER TABLE "staff_invites" ALTER COLUMN "role" TYPE "public"."staff_invite_role" USING "role"::text::"public"."staff_invite_role";--> statement-breakpoint
DROP TYPE "public"."staff_invite_role_previous";--> statement-breakpoint
ALTER TABLE "clinics" ALTER COLUMN "status" SET DEFAULT 'pending_setup';--> statement-breakpoint
ALTER TABLE "staff_invites" ADD COLUMN "approved_application_id" uuid;--> statement-breakpoint
ALTER TABLE "staff_invites" ADD CONSTRAINT "staff_invites_approved_application_id_clinic_applications_id_fk" FOREIGN KEY ("approved_application_id") REFERENCES "public"."clinic_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invites_owner_application_unique" ON "staff_invites" USING btree ("approved_application_id");--> statement-breakpoint
ALTER TABLE "staff_invites" ADD CONSTRAINT "staff_invites_owner_approval_check" CHECK (("staff_invites"."role" = 'owner' AND "staff_invites"."approved_application_id" IS NOT NULL) OR ("staff_invites"."role" <> 'owner' AND "staff_invites"."approved_application_id" IS NULL));
