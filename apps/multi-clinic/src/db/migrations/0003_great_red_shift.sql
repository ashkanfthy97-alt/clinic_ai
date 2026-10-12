CREATE TABLE "clinic_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"name" text NOT NULL,
	"building_name" text,
	"city" text NOT NULL,
	"address" text NOT NULL,
	"time_zone" text DEFAULT 'Asia/Tehran' NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	CONSTRAINT "clinic_branches_name_nonempty_check" CHECK (length(trim("clinic_branches"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD CONSTRAINT "clinic_branches_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clinic_branches_clinic_published_idx" ON "clinic_branches" USING btree ("clinic_id","is_published");