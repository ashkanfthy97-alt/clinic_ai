ALTER TABLE "google_attempts" DROP CONSTRAINT "google_attempts_role_check";--> statement-breakpoint
ALTER TABLE "google_pending" DROP CONSTRAINT "google_pending_role_check";--> statement-breakpoint
ALTER TABLE "google_attempts" ADD CONSTRAINT "google_attempts_role_check" CHECK ("google_attempts"."role" IN ('doctor','receptionist','patient','platform_admin'));--> statement-breakpoint
ALTER TABLE "google_pending" ADD CONSTRAINT "google_pending_role_check" CHECK ("google_pending"."role" IN ('doctor','receptionist','patient','platform_admin'));