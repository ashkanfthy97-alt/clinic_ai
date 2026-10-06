CREATE TABLE "patient_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_account_id" integer NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"password_fingerprint" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patient_sessions" ADD CONSTRAINT "patient_sessions_patient_account_id_patient_accounts_id_fk" FOREIGN KEY ("patient_account_id") REFERENCES "public"."patient_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "patient_sessions_token_hash_unique" ON "patient_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "patient_sessions_account_expiry_idx" ON "patient_sessions" USING btree ("patient_account_id","expires_at");