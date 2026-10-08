import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { loadModule } from './auth-module-harness.mjs';

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
    throw new Error('Patient-session integration requires an isolated local *_test database');
  }
}

test('PostgreSQL patient sessions support real login, logout revocation, expiry, invalidation, and own-record isolation', { skip: !testUrl }, async () => {
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const orm = await import('drizzle-orm');
  const schema = await import('../src/db/schema.ts');
  const { hashPassword } = await import('../src/lib/password.ts');
  const pool = new Pool({ connectionString: testUrl, max: 4, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  const db = drizzle(pool, { schema });
  const suffix = randomUUID();
  const [clinic] = await db.insert(schema.clinics).values({ slug: `patient-session-${suffix.slice(0, 8)}`, name: `Synthetic clinic ${suffix.slice(0, 8)}`, status: 'active' }).returning();
  const [patient] = await db.insert(schema.patients).values({
    clinicId: clinic.id, code: `PS-${suffix.slice(0, 16)}`, firstName: `SESSION_${suffix.slice(0, 8)}`, lastName: 'Synthetic', phone: '09120000000',
  }).returning();
  const [otherPatient] = await db.insert(schema.patients).values({
    clinicId: clinic.id, code: `PO-${suffix.slice(0, 16)}`, firstName: `OTHER_${suffix.slice(0, 8)}`, lastName: 'Synthetic', phone: '09120000001',
  }).returning();
  const password = 'synthetic-patient-password-123';
  const passwordHash = hashPassword(password);
  const [account] = await db.insert(schema.patientAccounts).values({ clinicId: clinic.id, patientId: patient.id, passwordHash, activatedAt: new Date() }).returning();
  let cookie;
  const cookieStore = {
    get: () => cookie ? { value: cookie } : undefined,
    set: (_name, value) => { cookie = value; },
    delete: () => { cookie = undefined; },
  };
  const sessionDependencies = {
    'drizzle-orm': orm,
    '@/db': { db },
    '@/db/schema': schema,
    '@/lib/session-cookie': { PATIENT_SESSION_COOKIE: 'clinic_patient_session' },
    '@/lib/i18n': { t: { a11y: { unauthorized: 'Unauthorized', forbidden: 'Forbidden' } } },
    'next/headers': { cookies: async () => cookieStore },
    react: { cache: (fn) => fn },
  };
  const sessionApi = loadModule('../src/lib/patient-session.ts', sessionDependencies, {
    process: { env: { SESSION_SECRET: 'synthetic-patient-integration-session-secret' } },
  });

  try {
    const passwordModule = await import('../src/lib/password.ts');
    const auth = loadModule('../src/app/actions/patient-auth.ts', {
      'drizzle-orm': orm,
      'next/navigation': { redirect: (path) => { throw new Error(`redirect:${path}`); } },
      '@/db': { db },
      '@/db/schema': schema,
      '@/lib/patient-auth-rules': await import('../src/lib/patient-auth-rules.ts'),
      '@/lib/patient-rate-limit': { clearPatientRateLimit: async () => {} },
      '@/lib/patient-session': sessionApi,
      '@/lib/patient-access-token': {},
      '@/lib/auth-rate-limit': { consumeAuthRateLimit: async () => true },
      '@/lib/password': passwordModule,
      '@/lib/i18n': { t: { portal: { invalidLogin: 'Invalid login' } } },
    });
    const form = new FormData();
    form.set('identifier', `${suffix}@patient.invalid`);
    form.set('password', password);
    await db.update(schema.patients).set({ email: `${suffix}@patient.invalid` }).where(orm.eq(schema.patients.id, patient.id));
    await assert.rejects(auth.loginPatient({}, form), /redirect:\/portal/);
    assert.equal((await sessionApi.getPatientSession()).patientId, patient.id);

    const portalQueries = loadModule('../src/lib/queries/patient-portal.ts', {
      ...sessionDependencies,
      '@/lib/patient-session': sessionApi,
      '@/lib/patient-calendar': { toPatientBusySlots: (rows) => rows },
    });
    await assert.rejects(portalQueries.getOwnPortalAppointments(otherPatient.id), /Forbidden/);
    await assert.rejects(portalQueries.getOwnPortalChart(otherPatient.id), /Forbidden/);
    assert.deepEqual(await portalQueries.getOwnPortalAppointments(patient.id), []);

    const copiedCookie = cookie;
    await assert.rejects(auth.logoutPatient(), /redirect:\/portal\/login/);
    cookie = copiedCookie;
    assert.equal(await sessionApi.getPatientSession(), null, 'logout replay must be denied');

    await sessionApi.createPatientSession({ patientId: patient.id, authMethod: 'password' });
    const passwordReplay = cookie;
    await db.update(schema.patientAccounts).set({ passwordHash: hashPassword('synthetic-new-password-123') }).where(orm.eq(schema.patientAccounts.id, account.id));
    cookie = passwordReplay;
    assert.equal(await sessionApi.getPatientSession(), null, 'password change must invalidate the old session');

    await sessionApi.createPatientSession({ patientId: patient.id, authMethod: 'password' });
    const expiredCookie = cookie;
    await db.update(schema.patientSessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(orm.eq(schema.patientSessions.patientAccountId, account.id));
    cookie = expiredCookie;
    assert.equal(await sessionApi.getPatientSession(), null, 'database expiry must be enforced');

    await sessionApi.createPatientSession({ patientId: patient.id, authMethod: 'password' });
    const inactiveCookie = cookie;
    await db.update(schema.patients).set({ status: 'inactive' }).where(orm.eq(schema.patients.id, patient.id));
    cookie = inactiveCookie;
    assert.equal(await sessionApi.getPatientSession(), null, 'inactive patients must lose portal access');
    await db.update(schema.patients).set({ status: 'active' }).where(orm.eq(schema.patients.id, patient.id));

    await sessionApi.createPatientSession({ patientId: patient.id, authMethod: 'password' });
    const deletedAccountCookie = cookie;
    await db.delete(schema.patientAccounts).where(orm.eq(schema.patientAccounts.id, account.id));
    cookie = deletedAccountCookie;
    assert.equal(await sessionApi.getPatientSession(), null, 'deleted accounts must lose portal access');
  } finally {
    await db.delete(schema.patientAccounts).where(orm.eq(schema.patientAccounts.id, account.id));
    await db.delete(schema.patients).where(orm.inArray(schema.patients.id, [patient.id, otherPatient.id]));
    await db.delete(schema.clinics).where(orm.eq(schema.clinics.id, clinic.id));
    await pool.end();
  }
});
