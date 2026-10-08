CREATE TABLE "patient_booking_quotas" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" varchar(10) NOT NULL,
	"patient_id" integer NOT NULL,
	"phone_hash" varchar(64) NOT NULL,
	"device_hash" varchar(64) NOT NULL,
	"request_id" varchar(64) NOT NULL,
	"appointment_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_booking_grants" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"phone" varchar(20) NOT NULL,
	"device_hash" varchar(64) NOT NULL,
	"purpose" varchar(16) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "public_otp_challenges" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"phone" varchar(20) NOT NULL,
	"phone_hash" varchar(64) NOT NULL,
	"device_hash" varchar(64) NOT NULL,
	"source_hash" varchar(64) NOT NULL,
	"purpose" varchar(16) NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"delivered" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "patient_booking_patient_day_unique" ON "patient_booking_quotas" USING btree ("patient_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_booking_phone_day_unique" ON "patient_booking_quotas" USING btree ("phone_hash","day");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_booking_device_day_unique" ON "patient_booking_quotas" USING btree ("device_hash","day");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_booking_device_request_unique" ON "patient_booking_quotas" USING btree ("device_hash","request_id");--> statement-breakpoint
CREATE INDEX "public_otp_phone_created_idx" ON "public_otp_challenges" USING btree ("phone_hash","created_at");--> statement-breakpoint
CREATE INDEX "public_otp_device_created_idx" ON "public_otp_challenges" USING btree ("device_hash","created_at");--> statement-breakpoint
CREATE INDEX "public_otp_source_created_idx" ON "public_otp_challenges" USING btree ("source_hash","created_at");