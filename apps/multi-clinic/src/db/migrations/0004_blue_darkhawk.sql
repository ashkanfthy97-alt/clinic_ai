CREATE TYPE "public"."media_status" AS ENUM('pending_review', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."profile_status" AS ENUM('draft', 'pending_review', 'published', 'changes_requested', 'suspended');--> statement-breakpoint
ALTER TYPE "public"."clinic_application_status" ADD VALUE 'request_changes';--> statement-breakpoint
CREATE TABLE "admin_mfa" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"secret_ciphertext" text NOT NULL,
	"enabled_at" timestamp with time zone,
	"last_step" integer DEFAULT -1 NOT NULL,
	"recovery_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"status" "media_status" DEFAULT 'pending_review' NOT NULL,
	"alt" text NOT NULL,
	"decorative" boolean DEFAULT false NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"checksum" text NOT NULL,
	"review_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_media_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "clinic_media_size_check" CHECK ("clinic_media"."byte_size" > 0 AND "clinic_media"."byte_size" <= 5242880)
);
--> statement-breakpoint
CREATE TABLE "password_recovery_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "password_recovery_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "consent_version" text;--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "edit_token_hash" text;--> statement-breakpoint
ALTER TABLE "clinic_applications" ADD COLUMN "review_reason" text;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "profile_status" "profile_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "languages" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "amenities" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "faq" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "verified_attributes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "profile_review_reason" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "mfa_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "staff_invites" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "admin_mfa" ADD CONSTRAINT "admin_mfa_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_media" ADD CONSTRAINT "clinic_media_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_media" ADD CONSTRAINT "clinic_media_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_recovery_tokens" ADD CONSTRAINT "password_recovery_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clinic_media_clinic_status_idx" ON "clinic_media" USING btree ("clinic_id","status");