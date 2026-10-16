ALTER TABLE patient_identities ALTER COLUMN phone_ciphertext DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE patient_identities ALTER COLUMN phone_lookup_hash DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE patient_identities ADD CONSTRAINT patient_phone_pair_check CHECK ((phone_ciphertext IS NULL) = (phone_lookup_hash IS NULL));
