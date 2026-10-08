import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeClinicRegistration, clinicSlugBase, registrationCodeMatches } from '../src/lib/clinic-registration-rules.ts';

test('clinic registration validates and normalizes owner and clinic fields', () => {
  assert.deepEqual(normalizeClinicRegistration({
    clinicName: '  مشگین کلینیک  ', ownerName: ' دکتر نمونه ', email: ' OWNER@EXAMPLE.COM ',
    phone: '۰۹۱۲۳۴۵۶۷۸۹', password: 'a-secure-password-123',
  }), {
    clinicName: 'مشگین کلینیک', ownerName: 'دکتر نمونه', email: 'owner@example.com',
    phone: '+989123456789', password: 'a-secure-password-123',
  });
});

test('registration rejects invalid contact, short password and oversized fields', () => {
  assert.equal(normalizeClinicRegistration({ clinicName: 'X', ownerName: 'Y', email: 'bad', phone: '123', password: 'short' }), null);
  assert.equal(normalizeClinicRegistration({ clinicName: 'x'.repeat(161), ownerName: 'Owner', email: 'a@b.co', phone: '09123456789', password: 'a-secure-password-123' }), null);
});

test('slug bases are stable, URL safe and have a fallback for Persian-only names', () => {
  assert.equal(clinicSlugBase('Meshgin Dental Clinic'), 'meshgin-dental-clinic');
  assert.equal(clinicSlugBase('مشگین کلینیک'), 'clinic');
});

test('verification code comparison rejects malformed and incorrect values', () => {
  assert.equal(registrationCodeMatches('123456', '۱۲۳۴۵۶'), true);
  assert.equal(registrationCodeMatches('123456', '123457'), false);
  assert.equal(registrationCodeMatches('123456', '12'), false);
});
