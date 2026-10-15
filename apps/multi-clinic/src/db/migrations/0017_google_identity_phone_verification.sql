CREATE TABLE "google_accounts" (
	"subject" text PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"patient_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_accounts_identity_check" CHECK ("google_accounts"."user_id" IS NOT NULL OR "google_accounts"."patient_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "google_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"state_hash" text NOT NULL,
	"browser_hash" text NOT NULL,
	"nonce" text NOT NULL,
	"verifier_ciphertext" text NOT NULL,
	"role" text NOT NULL,
	"origin" text NOT NULL,
	"link_user_id" uuid,
	"link_session_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "google_attempts_state_hash_unique" UNIQUE("state_hash"),
	CONSTRAINT "google_attempts_role_check" CHECK ("google_attempts"."role" IN ('doctor','receptionist','patient'))
);
--> statement-breakpoint
CREATE TABLE "google_pending" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"subject" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text NOT NULL,
	"origin" text NOT NULL,
	"link_user_id" uuid,
	"link_session_id" uuid,
	"phone_lookup_hash" text,
	"phone_ciphertext" text,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"code_attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "google_pending_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "google_pending_role_check" CHECK ("google_pending"."role" IN ('doctor','receptionist','patient'))
);
--> statement-breakpoint
CREATE TABLE "staff_verified_phones" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"phone_lookup_hash" text NOT NULL,
	"phone_ciphertext" text NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_verified_phones_phone_lookup_hash_unique" UNIQUE("phone_lookup_hash")
);
--> statement-breakpoint
ALTER TABLE "google_accounts" ADD CONSTRAINT "google_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_accounts" ADD CONSTRAINT "google_accounts_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_attempts" ADD CONSTRAINT "google_attempts_link_user_id_users_id_fk" FOREIGN KEY ("link_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_attempts" ADD CONSTRAINT "google_attempts_link_session_id_sessions_id_fk" FOREIGN KEY ("link_session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_pending" ADD CONSTRAINT "google_pending_link_user_id_users_id_fk" FOREIGN KEY ("link_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_pending" ADD CONSTRAINT "google_pending_link_session_id_sessions_id_fk" FOREIGN KEY ("link_session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_verified_phones" ADD CONSTRAINT "staff_verified_phones_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "google_attempts_expiry_idx" ON "google_attempts" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "google_pending_expiry_idx" ON "google_pending" USING btree ("expires_at");