import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import { loadModule, chain } from './auth-module-harness.mjs';
import { selectActiveClinicMembership } from '../src/lib/clinic-context.ts';
const schema = new Proxy({}, { get: (_, name) => new Proxy({ name }, { get: (_, column) => column === 'name' ? name : ({ name, column }) }) });
const orm = Object.fromEntries(['and','eq','gt','isNull','desc','ilike','isNotNull','or','gte','lt','inArray'].map(name => [name, () => ({})]));
const common = { 'drizzle-orm': orm, react: { cache: fn => fn }, '@/db/schema': schema, '@/lib/clinic-context': { selectActiveClinicMembership }, '@/lib/i18n': { t: { a11y: { unauthorized: 'Unauthorized', forbidden: 'Forbidden' } } } };
function sessionHarness() {
  let cookie; let persisted; let now = Date.now();
  const user = { id: 3, email: 'staff@synthetic.test', fullName: 'Synthetic staff', role: 'doctor', isActive: true, passwordHash: 'synthetic-hash' };
  const membership = { clinicId: 5, role: 'doctor', membershipStatus: 'active', status: 'active' };
  const clinic = { id: 5, status: 'active' };
  const db = {
    select: () => ({ from: table => chain(table.name === 'staffSessions' ? (persisted && !persisted.revokedAt && persisted.expiresAt.getTime() > now ? [persisted] : []) : table.name === 'clinicMemberships' ? [membership] : table.name === 'clinics' ? [clinic] : [user]) }),
    insert: () => ({ values: value => { persisted = { ...value }; return Promise.resolve(); } }),
    update: () => ({ set: value => ({ where: () => { if(persisted) Object.assign(persisted, value); return Promise.resolve(); } }) }),
  };
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const api = loadModule('../src/lib/session.ts', { ...common, '@/db': { db }, '@/lib/session-cookie': { SESSION_COOKIE: 'clinic_session' }, 'next/headers': { cookies: async () => ({ get: () => cookie ? { value: cookie } : undefined, set: (_, value) => { cookie = value; }, delete: () => { cookie = undefined; } }) } }, { Date: Clock, process: { env: { SESSION_SECRET: 'synthetic-test-secret' } } });
  return { api, user, membership, setCookie: value => { cookie = value; }, cookie: () => cookie, expire: () => { now += 13 * 3600000; }, revoke: () => { if (persisted) persisted.revokedAt = new Date(); } };
}
test('staff rejects legacy signed identity cookies without persisted expiry', async () => {
  const h = sessionHarness();
  const payload = Buffer.from(JSON.stringify({userId:3, role:'doctor'})).toString('base64url');
  h.setCookie(`${payload}.${createHmac('sha256','synthetic-test-secret').update(payload).digest('base64url')}`);
  assert.equal(await h.api.getSession(), null);
});
test('staff cookie validation rejects missing, fake and malformed cookies', async () => {
  const h = sessionHarness();
  for(const raw of [undefined,'x','one.two.three','.','abc.bad']) { h.setCookie(raw); assert.equal(await h.api.getSession(), null); }
});
test('issued staff session expires on server and ignores cookie replay', async () => {
  const h = sessionHarness(); await h.api.createSession({ userId:3, ...h.user });
  assert.equal((await h.api.getSession()).userId,3); assert.equal((await h.api.getSession()).clinicId,5); h.expire(); assert.equal(await h.api.getSession(),null);
});
test('logout revokes copied staff cookie and rejects replay', async () => {
  const h = sessionHarness(); await h.api.createSession({ userId:3, ...h.user }); const raw=h.cookie();
  await h.api.destroySession(); h.setCookie(raw); assert.equal(await h.api.getSession(),null);
});
test('staff rejects revoked sessions and inactive accounts', async () => {
  const h=sessionHarness(); await h.api.createSession({ userId:3, ...h.user }); h.user.isActive=false; assert.equal(await h.api.getSession(),null);
  h.user.isActive=true; h.revoke(); assert.equal(await h.api.getSession(),null);
});

test('verified clinic owner receives the doctor workspace role only within the owner clinic', async () => {
  const h = sessionHarness();
  h.membership.role = 'owner';
  await h.api.createSession({ userId: 3 });
  const session = await h.api.getSession();
  assert.equal(session.clinicId, 5);
  assert.equal(session.clinicRole, 'owner');
  assert.equal(session.role, 'doctor');
});
for (const file of ['patients','appointments','dashboard']) {
  test(`${file} staff data helpers authorize before any database read`, async () => {
    let reads=0;
    const api=loadModule(`../src/lib/queries/${file}.ts`, { ...common, '@/db': { db: { select: () => { reads++; return chain([]); } } }, '@/lib/session': { requireSession: async () => { throw new Error('Unauthorized'); }, getSession: async () => null }, '@/lib/patient-session': { getPatientSession: async () => null }, '@/lib/clinic-time': { clinicDayRange: () => ({start:new Date(),end:new Date()}) }, '@/lib/queries/appointments': { createAppointmentQueries: () => ({today: async () => []}) } });
    const calls=file==='patients' ? [()=>api.getPatientProfile(1),()=>api.getPatientLatestVisits(1),()=>api.getPatientAppointments(1),()=>api.getPatientTreatments(1),()=>api.getPatientDentalChart(1),()=>api.createPatientQueries().search('')] : file==='appointments' ? [()=>api.createAppointmentQueries().today(),()=>api.createAppointmentQueries().byPatient(1),()=>api.createAppointmentQueries().calendarWeek(new Date(),new Date())] : [()=>api.getAppointmentOptions(),()=>api.getCalendarDentists(),()=>api.getReceptionistDashboardData(),()=>api.getDoctorDashboardData(3)];
    for(const call of calls) { await assert.rejects(call,/Unauthorized/); assert.equal(reads,0); }
  });
}

test('patient portal own-record helpers reject absent or mismatched sessions before clinical reads', async () => {
 for(const session of [null,{patientId:2}]) {
  let reads=0;
  const api=loadModule('../src/lib/queries/patient-portal.ts',{...common,'@/db':{db:{select:()=>{reads++;return chain([]);}}},'@/lib/patient-session':{requirePatientSession:async()=>{if(!session)throw new Error('Unauthorized');return session;}},'@/lib/patient-calendar':{toPatientBusySlots:rows=>rows}});
  await assert.rejects(()=>api.getOwnPortalAppointments(1),/Unauthorized|Forbidden/);assert.equal(reads,0);
  await assert.rejects(()=>api.getOwnPortalChart(1),/Unauthorized|Forbidden/);assert.equal(reads,0);
 }
});
test('staff rejects tampering and password-change replay',async()=>{
 const h=sessionHarness();await h.api.createSession({userId:3,...h.user});const raw=h.cookie();
 h.setCookie(raw+'extra');assert.equal(await h.api.getSession(),null);h.setCookie(raw);
 h.user.passwordHash='new-password-hash';assert.equal(await h.api.getSession(),null);
});
test('HTTP logout route revokes the copied staff cookie before returning redirect',async()=>{
 const h=sessionHarness();await h.api.createSession({userId:3,...h.user});const raw=h.cookie();
 const route=loadModule('../src/app/api/auth/logout/route.ts',{'@/lib/session':{...h.api,SESSION_COOKIE:'clinic_session'},'next/server':{NextResponse:{redirect:()=>({cookies:{delete:()=>{}}})}}});
 await route.POST(new Request('https://synthetic.invalid/api/auth/logout',{method:'POST'}));h.setCookie(raw);assert.equal(await h.api.getSession(),null);
});
