import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
test("owner invitations expire, revoke, bind email and role, activate once and preserve password login", async () => {
  const d = await testDatabase();
  try {
    const applications = await import("../src/lib/platform/applications.ts"),
      mfa = await import("../src/lib/auth/mfa.ts"),
      passwords = await import("../src/lib/auth/password.ts");
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,platform_role,password_hash) VALUES ('admin@test.local','Admin','platform_admin',$1) RETURNING id",
        [await passwords.hashPassword("long-admin-password")],
      )
    ).rows;
    const setup = await mfa.beginMfaEnrollment(id),
      codes = await mfa.confirmMfaEnrollment(id, mfa.totpCode(setup.secret));
    const [{ id: sessionId }] = (
      await d.query(
        "INSERT INTO sessions(user_id,token_hash,expires_at,mfa_verified_at) VALUES ($1,'admin-session',now()+interval '1 day',now()) RETURNING id",
        [id],
      )
    ).rows;
    const actor = { userId: id, sessionId };
    const make = async (email, slug) => {
      const app = await applications.submitClinicApplication({
        clinicName: "Clinic",
        legalName: "Legal",
        treatmentCategory: "General",
        contactName: "Owner",
        contactEmail: email,
        contactPhone: "123",
        consentVersion: "2026-10-12",
        consentAccepted: "yes",
      });
      return applications.reviewClinicApplication(actor, app.applicationId, {
        decision: "approve",
        slug,
      });
    };
    const accept = await import(
      "../src/app/api/staff-invitations/accept/route.ts"
    );
    const send = async (token, email, extra = {}) => {
      const request = mutation("/api/staff-invitations/accept", {
        token,
        email,
        displayName: "Owner",
        password: "long-owner-password",
        ...extra,
      });
      return withRequest(request, () => accept.POST(request));
    };
    const expired = await make("expired@test.local", "expired");
    await d.exec(
      "UPDATE staff_invites SET expires_at=now()-interval '1 second'",
    );
    assert.equal(
      (await send(expired.invitationToken, "expired@test.local")).status,
      400,
    );
    const revoked = await make("revoked@test.local", "revoked");
    await d.exec(
      "UPDATE staff_invites SET revoked_at=now() WHERE email='revoked@test.local'",
    );
    assert.equal(
      (await send(revoked.invitationToken, "revoked@test.local")).status,
      400,
    );
    const valid = await make("owner@test.local", "valid");
    assert.equal(
      (await send(valid.invitationToken, "intruder@test.local")).status,
      400,
    );
    const accepted = await send(valid.invitationToken, "owner@test.local", {
      role: "platform_admin",
      platformRole: "platform_admin",
    });
    assert.equal(accepted.status, 200);
    assert.ok(accepted.headers.get("set-cookie")?.includes("HttpOnly"));
    assert.equal(
      (await send(valid.invitationToken, "owner@test.local")).status,
      400,
    );
    const owner = (
      await d.query("SELECT * FROM users WHERE email='owner@test.local'")
    ).rows[0];
    assert.equal(owner.platform_role, "member");
    assert.equal(
      (
        await d.query("SELECT role FROM clinic_memberships WHERE user_id=$1", [
          owner.id,
        ])
      ).rows[0].role,
      "owner",
    );
    assert.equal(
      (
        await d.query(
          "SELECT status,profile_status FROM clinics WHERE slug='valid'",
        )
      ).rows[0].status,
      "active",
    );
    assert.equal(
      (await d.query("SELECT profile_status FROM clinics WHERE slug='valid'"))
        .rows[0].profile_status,
      "draft",
    );
    const login = await import("../src/app/api/auth/login/route.ts");
    let request = mutation("/api/auth/login", {
      email: "owner@test.local",
      password: "long-owner-password",
    });
    assert.equal((await login.POST(request)).status, 200);
    request = mutation("/api/auth/login", {
      email: "admin@test.local",
      password: "long-admin-password",
    });
    assert.equal((await login.POST(request)).status, 401);
    request = mutation("/api/auth/login", {
      email: "admin@test.local",
      password: "long-admin-password",
      code: "999999",
    });
    assert.equal((await login.POST(request)).status, 401);
    request = mutation("/api/auth/login", {
      email: "admin@test.local",
      password: "long-admin-password",
      code: codes[0],
    });
    assert.equal((await login.POST(request)).status, 200);
    request = mutation("/api/auth/login", {
      email: "admin@test.local",
      password: "long-admin-password",
      code: codes[0],
    });
    assert.equal((await login.POST(request)).status, 401);
  } finally {
    await d.close();
  }
});
