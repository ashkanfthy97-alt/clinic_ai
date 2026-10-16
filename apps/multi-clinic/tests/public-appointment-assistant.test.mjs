import test from 'node:test';
import assert from 'node:assert/strict';
import { matchAppointmentOptions, normalizeAppointmentQuery } from '../src/lib/public-assistant/match.ts';
const options = [{clinicName:'کلینیک لبخند',slug:'smile',branchName:'شعبه تهران',branchId:'branch-a',practitionerName:'علی کریمی',practitionerId:'doctor-a',serviceName:'دندان‌پزشکی',serviceId:'service-a'}, {clinicName:'مطب حرکت',slug:'move',branchName:'شعبه شیراز',branchId:'branch-b',practitionerName:'مریم رضایی',practitionerId:'doctor-b',serviceName:'فیزیوتراپی',serviceId:'service-b'}];
test('public appointment matching normalizes Arabic letters and requires every search term',()=>{
 assert.equal(normalizeAppointmentQuery(' علي   كريمي '),'علی کریمی');
 assert.deepEqual(matchAppointmentOptions(options,'دکتر علي كريمي'),[options[0]]);
 assert.deepEqual(matchAppointmentOptions(options,'لبخند شیراز'),[]);
 assert.deepEqual(matchAppointmentOptions(options,''),options);
});
test('public appointment matching does not invent a practitioner or clinic',()=>{
 assert.deepEqual(matchAppointmentOptions(options,'ناشناخته'),[]);
 assert.deepEqual(matchAppointmentOptions([], 'دکتر'),[]);
});
