CREATE TABLE "assistant_action_confirmations" (
	"id" serial PRIMARY KEY NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"actor_type" varchar(16) NOT NULL,
	"actor_id" integer NOT NULL,
	"patient_account_id" integer,
	"role" varchar(20) NOT NULL,
	"tool" varchar(80) NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_action_confirmations_actor_role_check" CHECK (("assistant_action_confirmations"."actor_type" = 'staff' AND "assistant_action_confirmations"."role" IN ('doctor', 'receptionist') AND "assistant_action_confirmations"."patient_account_id" IS NULL) OR ("assistant_action_confirmations"."actor_type" = 'patient' AND "assistant_action_confirmations"."role" = 'patient' AND "assistant_action_confirmations"."patient_account_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "assistant_action_confirmations" ADD CONSTRAINT "assistant_action_confirmations_patient_account_id_patient_accounts_id_fk" FOREIGN KEY ("patient_account_id") REFERENCES "public"."patient_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_action_confirmations_token_hash_unique" ON "assistant_action_confirmations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "assistant_action_confirmations_actor_expiry_idx" ON "assistant_action_confirmations" USING btree ("actor_type","actor_id","expires_at");