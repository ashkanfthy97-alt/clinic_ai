CREATE TYPE "public"."platform_access_scope" AS ENUM('read_only', 'read_write');--> statement-breakpoint
CREATE TABLE "platform_access_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"clinic_id" integer NOT NULL,
	"scope" "platform_access_scope" NOT NULL,
	"purpose" varchar(280) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_access_grants_purpose_check" CHECK (length(trim("platform_access_grants"."purpose")) BETWEEN 12 AND 280)
);
--> statement-breakpoint
DROP INDEX "platform_role_grants_user_role_unique";--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "platform_access_grant_id" integer;--> statement-breakpoint
ALTER TABLE "platform_access_grants" ADD CONSTRAINT "platform_access_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_access_grants" ADD CONSTRAINT "platform_access_grants_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_access_grants_user_expiry_idx" ON "platform_access_grants" USING btree ("user_id","expires_at","revoked_at");--> statement-breakpoint
CREATE INDEX "platform_access_grants_clinic_expiry_idx" ON "platform_access_grants" USING btree ("clinic_id","expires_at","revoked_at");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_platform_access_grant_id_platform_access_grants_id_fk" FOREIGN KEY ("platform_access_grant_id") REFERENCES "public"."platform_access_grants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_platform_access_grant_idx" ON "audit_log" USING btree ("platform_access_grant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_role_grants_user_role_unique" ON "platform_role_grants" USING btree ("user_id","role") WHERE "platform_role_grants"."revoked_at" IS NULL;