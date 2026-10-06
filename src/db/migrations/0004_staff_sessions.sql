-- Additive: invalidates legacy stateless cookies without modifying staff or clinical data.
CREATE TABLE "staff_sessions" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "token_hash" varchar(64) NOT NULL,
  "password_fingerprint" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "staff_sessions_token_hash_unique" ON "staff_sessions" ("token_hash");
--> statement-breakpoint
CREATE INDEX "staff_sessions_user_expiry_idx" ON "staff_sessions" ("user_id", "expires_at");
