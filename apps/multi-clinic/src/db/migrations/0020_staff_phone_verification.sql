CREATE TABLE staff_phone_challenges (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 phone_lookup_hash text NOT NULL, phone_ciphertext text NOT NULL,
 code_hash text NOT NULL, attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 expires_at timestamptz NOT NULL
);
