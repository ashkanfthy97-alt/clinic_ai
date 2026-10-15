CREATE TABLE "clinic_patient_profiles" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "clinic_id" uuid NOT NULL CONSTRAINT "clinic_patient_profiles_clinic_id_clinics_id_fk" REFERENCES "clinics"("id") ON DELETE restrict ON UPDATE no action, "patient_id" uuid NOT NULL CONSTRAINT "clinic_patient_profiles_patient_id_patient_identities_id_fk" REFERENCES "patient_identities"("id") ON DELETE restrict ON UPDATE no action, "code" text NOT NULL, "profile_ciphertext" text NOT NULL, "status" text NOT NULL DEFAULT 'active', "deleted_at" timestamptz, "created_at" timestamptz NOT NULL DEFAULT now(), "updated_at" timestamptz NOT NULL DEFAULT now(), CONSTRAINT "clinic_patient_profiles_status_check" CHECK ("status" IN ('active','inactive'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_patient_profiles_tenant_patient_unique" ON "clinic_patient_profiles" ("clinic_id","patient_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_patient_profiles_tenant_code_unique" ON "clinic_patient_profiles" ("clinic_id","code");
--> statement-breakpoint
CREATE TABLE "dental_treatments" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "clinic_id" uuid NOT NULL, "patient_id" uuid NOT NULL, "appointment_id" uuid NOT NULL, "practitioner_id" uuid NOT NULL, "tooth_ref" integer, "content_ciphertext" text NOT NULL, "performed_at" timestamptz NOT NULL DEFAULT now(), "delivery_status" text NOT NULL DEFAULT 'pending', "delivery_attempts" integer NOT NULL DEFAULT 0,
 CONSTRAINT "dental_treatments_clinic_id_appointment_id_patient_id_appointments_clinic_id_id_patient_id_fk" FOREIGN KEY ("clinic_id","appointment_id","patient_id") REFERENCES "appointments"("clinic_id","id","patient_id"),
 CONSTRAINT "dental_treatments_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "clinic_practitioners"("clinic_id","id"),
 CONSTRAINT "dental_treatments_tooth_check" CHECK ("tooth_ref" IS NULL OR ("tooth_ref" BETWEEN 11 AND 48 AND "tooth_ref" % 10 BETWEEN 1 AND 8)), CONSTRAINT "dental_treatments_delivery_check" CHECK ("delivery_status" IN ('pending','sent','unconfigured','failed') AND "delivery_attempts" >= 0)
);
--> statement-breakpoint
CREATE INDEX "dental_treatments_tenant_patient_idx" ON "dental_treatments" ("clinic_id","patient_id","performed_at");
