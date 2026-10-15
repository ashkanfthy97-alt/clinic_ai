
CREATE TABLE "medical_buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"address" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medical_buildings_text_check" CHECK (length(trim("medical_buildings"."name"))>0 AND length(trim("medical_buildings"."city"))>0 AND length(trim("medical_buildings"."address"))>0)
);
--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD COLUMN "building_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "medical_buildings_identity_unique" ON "medical_buildings" USING btree ("name","city","address");--> statement-breakpoint
CREATE INDEX "medical_buildings_city_active_idx" ON "medical_buildings" USING btree ("city","active");--> statement-breakpoint
ALTER TABLE "clinic_branches" ADD CONSTRAINT "clinic_branches_building_id_medical_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."medical_buildings"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
INSERT INTO medical_buildings(name,city,address) SELECT DISTINCT trim(building_name),trim(city),trim(address) FROM clinic_branches WHERE building_name IS NOT NULL AND length(trim(building_name))>0 ON CONFLICT(name,city,address) DO NOTHING;
--> statement-breakpoint
UPDATE clinic_branches cb SET building_id=b.id,building_name=b.name FROM medical_buildings b WHERE trim(cb.building_name)=b.name AND trim(cb.city)=b.city AND trim(cb.address)=b.address;
