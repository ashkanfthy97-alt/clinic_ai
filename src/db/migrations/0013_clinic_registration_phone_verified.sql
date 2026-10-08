DROP INDEX "doctor_schedule_settings_doctor_unique";--> statement-breakpoint
DROP INDEX "doctor_time_off_doctor_range_idx";--> statement-breakpoint
DROP INDEX "doctor_weekly_absences_doctor_day_idx";--> statement-breakpoint
DROP INDEX "doctor_working_days_doctor_day_unique";--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "phone_verified_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_schedule_settings_doctor_clinic_unique" ON "doctor_schedule_settings" USING btree ("doctor_id","clinic_id");--> statement-breakpoint
CREATE INDEX "doctor_time_off_doctor_clinic_range_idx" ON "doctor_time_off" USING btree ("doctor_id","clinic_id","starts_at","ends_at");--> statement-breakpoint
CREATE INDEX "doctor_weekly_absences_doctor_clinic_day_idx" ON "doctor_weekly_absences" USING btree ("doctor_id","clinic_id","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_working_days_doctor_clinic_day_unique" ON "doctor_working_days" USING btree ("doctor_id","clinic_id","day_of_week");