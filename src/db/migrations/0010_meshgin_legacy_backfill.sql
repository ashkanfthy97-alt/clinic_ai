-- Custom SQL migration file, put your code below! --
DO $$
DECLARE
  v_clinic_id integer;
  v_table text;
  v_conflict boolean;
  v_patient record;
  v_identity_id integer;
BEGIN
  IF EXISTS (
    SELECT 1 FROM clinics
    WHERE slug = 'meshgin-clinic' AND name <> 'مشگین کلینیک'
  ) THEN
    RAISE EXCEPTION 'Meshgin clinic slug is already registered with a different name';
  END IF;

  INSERT INTO clinics (slug, name, status)
  VALUES ('meshgin-clinic', 'مشگین کلینیک', 'active')
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO STRICT v_clinic_id FROM clinics WHERE slug = 'meshgin-clinic';

  FOREACH v_table IN ARRAY ARRAY[
    'patients', 'patient_accounts', 'doctor_schedule_settings', 'doctor_working_days',
    'doctor_weekly_absences', 'doctor_time_off', 'patient_access_tokens',
    'medical_histories', 'appointments', 'tooth_records', 'treatment_records',
    'audit_log', 'assistant_action_confirmations', 'staff_sessions', 'patient_sessions',
    'public_otp_challenges', 'public_booking_grants', 'patient_booking_quotas'
  ] LOOP
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %I WHERE clinic_id IS NOT NULL AND clinic_id <> $1)',
      v_table
    ) INTO v_conflict USING v_clinic_id;
    IF v_conflict THEN
      RAISE EXCEPTION 'Legacy backfill found rows already assigned to another clinic in %', v_table;
    END IF;
  END LOOP;

  INSERT INTO clinic_memberships (clinic_id, user_id, role, status)
  SELECT v_clinic_id,
         id,
         role::text::clinic_membership_role,
         CASE WHEN is_active THEN 'active'::clinic_membership_status ELSE 'suspended'::clinic_membership_status END
  FROM users
  ON CONFLICT (clinic_id, user_id) DO NOTHING;

  FOR v_patient IN
    SELECT id, first_name, last_name, date_of_birth, gender, phone, email
    FROM patients
    WHERE patient_identity_id IS NULL
    ORDER BY id
  LOOP
    INSERT INTO patient_identities (first_name, last_name, date_of_birth, gender, phone, email)
    VALUES (v_patient.first_name, v_patient.last_name, v_patient.date_of_birth,
            v_patient.gender, v_patient.phone, v_patient.email)
    RETURNING id INTO v_identity_id;

    UPDATE patients
    SET patient_identity_id = v_identity_id
    WHERE id = v_patient.id AND patient_identity_id IS NULL;
  END LOOP;

  UPDATE patients SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE patient_accounts SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE doctor_schedule_settings SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE doctor_working_days SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE doctor_weekly_absences SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE doctor_time_off SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE patient_access_tokens SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE medical_histories SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE appointments SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE tooth_records SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE treatment_records SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE audit_log SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE assistant_action_confirmations SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE staff_sessions SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE patient_sessions SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE public_otp_challenges SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE public_booking_grants SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;
  UPDATE patient_booking_quotas SET clinic_id = v_clinic_id WHERE clinic_id IS NULL;

  INSERT INTO audit_log (clinic_id, action, entity, entity_id, diff)
  SELECT v_clinic_id,
         'tenant.legacy_backfill.meshgin.v1',
         'migration',
         '0010_meshgin_legacy_backfill',
         jsonb_build_object(
           'mapping', 'meshgin-clinic',
           'patients', (SELECT count(*) FROM patients WHERE clinic_id = v_clinic_id),
           'appointments', (SELECT count(*) FROM appointments WHERE clinic_id = v_clinic_id),
           'staffMemberships', (SELECT count(*) FROM clinic_memberships WHERE clinic_id = v_clinic_id)
         )::text
  WHERE NOT EXISTS (
    SELECT 1 FROM audit_log
    WHERE clinic_id = v_clinic_id AND action = 'tenant.legacy_backfill.meshgin.v1'
      AND entity_id = '0010_meshgin_legacy_backfill'
  );
END $$;
--> statement-breakpoint
