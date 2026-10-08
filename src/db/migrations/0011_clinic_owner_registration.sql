CREATE TABLE "clinic_registration_challenges" (
	"id" varchar(48) PRIMARY KEY NOT NULL,
	"clinic_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"phone_hash" varchar(64) NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"delivered" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinic_memberships" DROP CONSTRAINT "clinic_memberships_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "phone" varchar(20);--> statement-breakpoint
ALTER TABLE "clinic_registration_challenges" ADD CONSTRAINT "clinic_registration_challenges_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_registration_challenges" ADD CONSTRAINT "clinic_registration_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clinic_registration_challenges_phone_created_idx" ON "clinic_registration_challenges" USING btree ("phone_hash","created_at");--> statement-breakpoint
ALTER TABLE "clinic_memberships" ADD CONSTRAINT "clinic_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;