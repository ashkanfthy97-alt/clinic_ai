CREATE TABLE "assistant_confirmations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"clinic_id" uuid NOT NULL,
	"role" "clinic_membership_role" NOT NULL,
	"payload_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_confirmations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "clinical_note_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"content_ciphertext" text NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_note_revisions_revision_positive_check" CHECK ("clinical_note_revisions"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "clinical_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"specialty" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_notes_specialty_nonempty_check" CHECK (length(trim("clinical_notes"."specialty")) > 0)
);
--> statement-breakpoint
CREATE TABLE "dental_charts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"practitioner_id" uuid NOT NULL,
	"specialty" text DEFAULT 'دندان‌پزشکی' NOT NULL,
	"chart_ciphertext" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dental_charts_specialty_check" CHECK ("dental_charts"."specialty" = 'دندان‌پزشکی')
);
--> statement-breakpoint
ALTER TABLE "assistant_confirmations" ADD CONSTRAINT "assistant_confirmations_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_confirmations" ADD CONSTRAINT "assistant_confirmations_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_note_revisions" ADD CONSTRAINT "clinical_note_revisions_note_id_clinical_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."clinical_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_note_revisions" ADD CONSTRAINT "clinical_note_revisions_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_practitioner_id_clinic_practitioners_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "public"."clinic_practitioners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dental_charts" ADD CONSTRAINT "dental_charts_patient_id_patient_identities_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patient_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dental_charts" ADD CONSTRAINT "dental_charts_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dental_charts" ADD CONSTRAINT "dental_charts_practitioner_id_clinic_practitioners_id_fk" FOREIGN KEY ("practitioner_id") REFERENCES "public"."clinic_practitioners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dental_charts" ADD CONSTRAINT "dental_charts_clinic_id_practitioner_id_clinic_practitioners_clinic_id_id_fk" FOREIGN KEY ("clinic_id","practitioner_id") REFERENCES "public"."clinic_practitioners"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_confirmations_actor_clinic_idx" ON "assistant_confirmations" USING btree ("actor_user_id","clinic_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "clinical_note_revisions_note_revision_unique" ON "clinical_note_revisions" USING btree ("note_id","revision");--> statement-breakpoint
CREATE INDEX "clinical_notes_patient_clinic_idx" ON "clinical_notes" USING btree ("patient_id","clinic_id","created_at");--> statement-breakpoint
CREATE INDEX "clinical_notes_appointment_idx" ON "clinical_notes" USING btree ("appointment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dental_charts_clinic_patient_unique" ON "dental_charts" USING btree ("clinic_id","patient_id");