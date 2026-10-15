CREATE TABLE "assistant_provider_operations" (
	"lease_id" uuid PRIMARY KEY NOT NULL,
	"actor_key" varchar(64) NOT NULL,
	"operation_key" varchar(64) NOT NULL,
	"payload_key" varchar(64) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"lease_until" timestamp with time zone NOT NULL,
	"dedupe_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_provider_windows" (
	"actor_key" varchar(64) PRIMARY KEY NOT NULL,
	"attempts" integer NOT NULL,
	"window_until" timestamp with time zone NOT NULL,
	CONSTRAINT "assistant_provider_windows_attempts_check" CHECK ("assistant_provider_windows"."attempts" > 0)
);
--> statement-breakpoint
CREATE INDEX "assistant_provider_operations_actor_idx" ON "assistant_provider_operations" USING btree ("actor_key");--> statement-breakpoint
CREATE INDEX "assistant_provider_operations_expiry_idx" ON "assistant_provider_operations" USING btree ("dedupe_until","lease_until");--> statement-breakpoint
CREATE INDEX "assistant_provider_windows_expiry_idx" ON "assistant_provider_windows" USING btree ("window_until");