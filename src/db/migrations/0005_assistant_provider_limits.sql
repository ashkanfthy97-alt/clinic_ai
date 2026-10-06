-- Aggregate paid-provider admission; no patient text, audio or credentials stored.
CREATE TABLE "assistant_provider_windows" (
  "actor_key" varchar(64) PRIMARY KEY NOT NULL,
  "attempts" integer NOT NULL CHECK ("attempts" > 0),
  "window_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "assistant_provider_windows_expiry_idx" ON "assistant_provider_windows" ("window_until");
--> statement-breakpoint
CREATE TABLE "assistant_provider_operations" (
  "lease_id" uuid PRIMARY KEY NOT NULL,
  "actor_key" varchar(64) NOT NULL,
  "operation_key" varchar(64) NOT NULL,
  "payload_key" varchar(64) NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  "lease_until" timestamp with time zone NOT NULL,
  "dedupe_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "assistant_provider_operations_actor_idx" ON "assistant_provider_operations" ("actor_key");
--> statement-breakpoint
CREATE INDEX "assistant_provider_operations_expiry_idx" ON "assistant_provider_operations" ("dedupe_until", "lease_until");
