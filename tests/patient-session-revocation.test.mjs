import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './auth-module-harness.mjs';

function patientSessionHarness() {
  let cookie;
  let now = Date.now();
  const account = {
    id: 22, patientAccountId: 22, patientId: 11, clinicId: 3, accountClinicId: 3, clinicStatus: 'active', passwordHash: 'synthetic-patient-password-hash',
    activatedAt: new Date(now), firstName: 'بیمار', lastName: 'آزمایشی', phone: '09120000000',
    status: 'active', deletedAt: null,
  };
  const sessions = [];
  let reads = 0;
  const col = (table, column) => ({ table, column });
  const schema = {
    patientAccounts: { id: col('patientAccounts', 'id'), patientId: col('patientAccounts', 'patientId'), clinicId: col('patientAccounts', 'clinicId'), passwordHash: col('patientAccounts', 'passwordHash'), activatedAt: col('patientAccounts', 'activatedAt') },
    patients: { id: col('patients', 'id'), clinicId: col('patients', 'clinicId'), firstName: col('patients', 'firstName'), lastName: col('patients', 'lastName'), phone: col('patients', 'phone'), status: col('patients', 'status'), deletedAt: col('patients', 'deletedAt') },
    clinics: { id: col('clinics', 'id'), status: col('clinics', 'status') },
    patientSessions: { tokenHash: col('patientSessions', 'tokenHash'), patientAccountId: col('patientSessions', 'patientAccountId'), clinicId: col('patientSessions', 'clinicId'), expiresAt: col('patientSessions', 'expiresAt'), revokedAt: col('patientSessions', 'revokedAt'), passwordFingerprint: col('patientSessions', 'passwordFingerprint') },
  };
  const orm = {
    eq: (column, value) => ({ op: 'eq', column, value }),
    and: (...conditions) => ({ op: 'and', conditions }),
    isNull: (column) => ({ op: 'null', column }),
    gt: (column, value) => ({ op: 'gt', column, value }),
  };
  const matches = (row, condition) => {
    if (!condition) return true;
    if (condition.op === 'and') return condition.conditions.every((item) => matches(row, item));
    if (condition.op === 'eq') return row[condition.column.column] === condition.value;
    if (condition.op === 'null') return row[condition.column.column] == null;
    if (condition.op === 'gt') return row[condition.column.column] > condition.value;
    return false;
  };
  const db = {
    select: () => {
      reads++;
      let table, condition;
      const query = {
        from(value) { table = value; return query; },
        innerJoin() { return query; },
        where(value) { condition = value; return query; },
        limit() { return query; },
        then(resolve, reject) {
          const rows = table === schema.patientSessions
            ? sessions.filter((row) => matches(row, condition))
            : matches(account, condition) && account.status === 'active' && account.deletedAt === null ? [{ ...account }] : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return query;
    },
    insert: (table) => ({ values: (row) => {
      if (table !== schema.patientSessions) throw new Error('Unexpected insert table');
      sessions.push({ id: sessions.length + 1, ...row });
      return Promise.resolve();
    } }),
    update: (table) => ({ set: (values) => ({ where: (condition) => {
      if (table !== schema.patientSessions) throw new Error('Unexpected update table');
      for (const row of sessions) if (matches(row, condition)) Object.assign(row, values);
      return Promise.resolve();
    } }) }),
  };
  const nextCookies = {
    get: () => cookie ? { value: cookie } : undefined,
    set: (_name, value) => { cookie = value; },
    delete: () => { cookie = undefined; },
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const api = loadModule('../src/lib/patient-session.ts', {
    'drizzle-orm': orm,
    '@/db': { db },
    '@/db/schema': schema,
    '@/lib/session-cookie': { PATIENT_SESSION_COOKIE: 'clinic_patient_session' },
    '@/lib/i18n': { t: { a11y: { unauthorized: 'Unauthorized' } } },
    'next/headers': { cookies: async () => nextCookies },
    react: { cache: (fn) => fn },
  }, { Date: Clock, process: { env: { SESSION_SECRET: 'synthetic-patient-session-secret' } } });
  return { api, account, cookie: () => cookie, restoreCookie: (value) => { cookie = value; }, sessions, reads: () => reads, advance: (ms) => { now += ms; } };
}

test('patient logout revokes a copied cookie so replay cannot restore portal access', async () => {
  const h = patientSessionHarness();
  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  const copiedCookie = h.cookie();
  assert.equal((await h.api.getPatientSession()).patientId, 11);
  await h.api.destroyPatientSession();
  h.restoreCookie(copiedCookie);
  assert.equal(await h.api.getPatientSession(), null);
});

test('patient password change and deactivation invalidate an existing session', async () => {
  const h = patientSessionHarness();
  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  const copiedCookie = h.cookie();
  h.account.passwordHash = 'new-synthetic-password-hash';
  h.restoreCookie(copiedCookie);
  assert.equal(await h.api.getPatientSession(), null);

  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  const secondCookie = h.cookie();
  h.account.status = 'inactive';
  h.restoreCookie(secondCookie);
  assert.equal(await h.api.getPatientSession(), null);
});

test('patient portal rejects mismatched tenant links and inactive clinic sessions', async () => {
  const h = patientSessionHarness();
  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  const copiedCookie = h.cookie();
  h.account.accountClinicId = 4;
  h.restoreCookie(copiedCookie);
  assert.equal(await h.api.getPatientSession(), null);

  h.account.accountClinicId = 3;
  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  h.account.clinicStatus = 'suspended';
  h.restoreCookie(h.cookie());
  assert.equal(await h.api.getPatientSession(), null);
});

test('patient missing, malformed, tampered and expired cookies are rejected before account reads', async () => {
  const h = patientSessionHarness();
  for (const cookie of [undefined, 'x', 'broken.signature.extra', '.']) {
    h.restoreCookie(cookie);
    assert.equal(await h.api.getPatientSession(), null);
  }
  assert.equal(h.reads(), 0);

  await h.api.createPatientSession({ patientId: 11, authMethod: 'password' });
  const validCookie = h.cookie();
  h.restoreCookie(`${validCookie}!`);
  assert.equal(await h.api.getPatientSession(), null);
  assert.equal(h.reads(), 1);

  h.restoreCookie(validCookie);
  h.advance(13 * 60 * 60 * 1000);
  assert.equal(await h.api.getPatientSession(), null);
  assert.equal(h.reads(), 1);
});
