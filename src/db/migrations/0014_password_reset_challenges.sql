CREATE TABLE "password_reset_challenges" (
	"id" varchar(48) PRIMARY KEY NOT NULL,
	"actor_type" varchar(16) NOT NULL,
	"user_id" integer,
	"patient_account_id" integer,
	"clinic_id" integer,
	"browser_token_hash" varchar(64) NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"delivered" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_challenges_actor_check" CHECK (("password_reset_challenges"."actor_type" = 'staff' AND "password_reset_challenges"."user_id" IS NOT NULL AND "password_reset_challenges"."patient_account_id" IS NULL AND "password_reset_challenges"."clinic_id" IS NULL) OR ("password_reset_challenges"."actor_type" = 'patient' AND "password_reset_challenges"."user_id" IS NULL AND "password_reset_challenges"."patient_account_id" IS NOT NULL AND "password_reset_challenges"."clinic_id" IS NOT NULL)),
	CONSTRAINT "password_reset_challenges_attempts_check" CHECK ("password_reset_challenges"."attempts" BETWEEN 0 AND 5)
);
--> statement-breakpoint
ALTER TABLE "password_reset_challenges" ADD CONSTRAINT "password_reset_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_challenges" ADD CONSTRAINT "password_reset_challenges_patient_account_id_patient_accounts_id_fk" FOREIGN KEY ("patient_account_id") REFERENCES "public"."patient_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_challenges" ADD CONSTRAINT "password_reset_challenges_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "password_reset_challenges_user_created_idx" ON "password_reset_challenges" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "password_reset_challenges_patient_created_idx" ON "password_reset_challenges" USING btree ("patient_account_id","created_at");