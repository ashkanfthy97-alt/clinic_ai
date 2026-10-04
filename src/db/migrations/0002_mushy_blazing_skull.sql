CREATE TABLE "patient_auth_rate_limits" (
	"id" serial PRIMARY KEY NOT NULL,
	"key_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"window_started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "patient_auth_rate_limits_key_unique" ON "patient_auth_rate_limits" USING btree ("key_hash");