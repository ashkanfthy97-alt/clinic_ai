import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAcceptClinicInvitation,
  createClinicInvitationToken,
  hashClinicInvitationToken,
  normalizeInvitationEmail,
} from '../src/lib/clinic-invitation-rules.ts';

test('normalizes invitation recipients without accepting malformed addresses', () => {
  assert.equal(normalizeInvitationEmail(' Receptionist@Clinic.Example '), 'receptionist@clinic.example');
  assert.equal(normalizeInvitationEmail('not-an-email'), null);
  assert.equal(normalizeInvitationEmail(''), null);
});

test('generates opaque single-use URL tokens and stores only a digest', () => {
  const first = createClinicInvitationToken();
  const second = createClinicInvitationToken();
  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.tokenHash, hashClinicInvitationToken(first.token));
  assert.match(first.tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.tokenHash, first.token);
  assert.notEqual(first.tokenHash, second.tokenHash);
  assert.equal(hashClinicInvitationToken('malformed'), null);
});

test('acceptance requires a live, unconsumed invite, active clinic and matching recipient', () => {
  const now = new Date('2026-10-08T12:00:00Z');
  const invitation = { emailNormalized: 'receptionist@clinic.example', expiresAt: new Date(now.getTime() + 60_000), acceptedAt: null, revokedAt: null };
  assert.equal(canAcceptClinicInvitation(invitation, 'active', 'receptionist@clinic.example', now), true);
  assert.equal(canAcceptClinicInvitation(invitation, 'active', 'other@clinic.example', now), false);
  assert.equal(canAcceptClinicInvitation({ ...invitation, expiresAt: now }, 'active', invitation.emailNormalized, now), false);
  assert.equal(canAcceptClinicInvitation({ ...invitation, acceptedAt: now }, 'active', invitation.emailNormalized, now), false);
  assert.equal(canAcceptClinicInvitation({ ...invitation, revokedAt: now }, 'active', invitation.emailNormalized, now), false);
  assert.equal(canAcceptClinicInvitation(invitation, 'suspended', invitation.emailNormalized, now), false);
});
