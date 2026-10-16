import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
test("applications remain pending and use private correction capability", async () => {
  const d = await testDatabase();
  try {
    const m = await import("../src/lib/platform/applications.ts");
    assert.equal(typeof m.submitClinicApplication, "function");
    const input = {
      clinicName: "Clinic",
      insuranceContracts: {base:["health"],supplementary:["supp-0"],otherBase:"",otherSupplementary:""},
      legalName: "Legal",
      treatmentCategory: "General",
      contactName: "Owner",
      contactEmail: "owner@test.local",
      contactPhone: "123",
      consentVersion: "2026-10-12",
      consentAccepted: "yes",
    };
    const app = await m.submitClinicApplication({
      ...input,
      platformRole: "platform_admin",
      status: "approved",
    });
    assert.equal(
      (await d.query("SELECT status FROM clinic_applications")).rows[0].status,
      "pending",
    );
    assert.equal((await d.query("SELECT * FROM users")).rows.length, 0);
    assert.deepEqual((await d.query("SELECT insurance_contracts FROM clinic_applications")).rows[0].insurance_contracts.base,["health"]);
    assert.equal(
      JSON.stringify(
        (await d.query("SELECT * FROM clinic_applications")).rows,
      ).includes(app.editToken),
      false,
    );
    await assert.rejects(m.resubmitClinicApplication("wrong", input));
    const [{ id }] = (
      await d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows;
    const mfa = await import("../src/lib/auth/mfa.ts");
    const setup = await mfa.beginMfaEnrollment(id);
    await mfa.confirmMfaEnrollment(id, mfa.totpCode(setup.secret));
    const [{ id: sessionId }] = (
      await d.query(
        "INSERT INTO sessions(user_id,token_hash,expires_at,mfa_verified_at) VALUES ($1,'admin-session',now()+interval '1 day',now()) RETURNING id",
        [id],
      )
    ).rows;
    const actor = { userId: id, sessionId };
    await m.reviewClinicApplication(actor, app.applicationId, {
      decision: "request_changes",
      reason: "Fix name",
    });
    await m.resubmitClinicApplication(app.editToken, input);
    await m.reviewClinicApplication(actor, app.applicationId, {
      decision: "reject",
      reason: "Rejected",
    });
    await m.resubmitClinicApplication(app.editToken, input);
    await assert.rejects(
      m.reviewClinicApplication(
        { userId: id, sessionId: "00000000-0000-4000-8000-000000000001" },
        app.applicationId,
        { decision: "approve", slug: "clinic" },
      ),
    );
    const approved = await m.reviewClinicApplication(actor, app.applicationId, {
      decision: "approve",
      slug: "clinic",
    });
    assert.ok(approved.invitationToken);
    const duplicate = await m.submitClinicApplication({
      ...input,
      contactEmail: "other@test.local",
    });
    const auth = await import("../src/lib/auth/session.ts");
    const session = await auth.createSession(id, true);
    const cookie = auth.sessionCookieName() + "=" + session.token;
    const reviewRoute = await import(
      "../src/app/api/platform/clinic-applications/[applicationId]/review/route.ts"
    );
    const duplicateRequest = mutation(
      "/api/platform/clinic-applications/" +
        duplicate.applicationId +
        "/review",
      { decision: "approve", slug: "clinic" },
      cookie,
    );
    const duplicateResponse = await withRequest(duplicateRequest, () =>
      reviewRoute.POST(duplicateRequest, {
        params: Promise.resolve({ applicationId: duplicate.applicationId }),
      }),
    );
    assert.equal(duplicateResponse.status, 409);
    assert.equal(
      (await d.query("SELECT count(*) AS count FROM clinics")).rows[0].count,
      1,
    );

    assert.equal(
      (await m.getApplicationForEdit(app.editToken)).status,
      "approved",
    );
    assert.equal(
      (await d.query("SELECT profile_status FROM clinics")).rows[0]
        .profile_status,
      "draft",
    );
    const profiles = await import("../src/lib/platform/profiles.ts");
    assert.equal(typeof profiles.saveClinicProfile, "function");
    const [{ id: ownerId }] = (
      await d.query(
        "INSERT INTO users(email,display_name) VALUES ('profile@test.local','Owner') RETURNING id",
      )
    ).rows;
    const clinicId = (await d.query("SELECT id FROM clinics")).rows[0].id;
    await d.query("UPDATE clinics SET status='active' WHERE id=$1", [clinicId]);
    await d.query(
      "INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES ($1,$2,'owner')",
      [clinicId, ownerId],
    );
    const scope = { userId: ownerId, clinicId, role: "owner" };
    await profiles.saveClinicProfile(scope, {
      name: "Clinic",
      description: "Intro",
      publicPhone: "123",
      publicAddress: "Address",
      languages: "fa,en",
      amenities: "ramp",
      faq: JSON.stringify([{ question: "Q", answer: "A" }]),
      branchName: "Main",
      city: "Tehran",
      branchAddress: "Address",
      verifiedAttributes: ["legalName"],
    });
    await d.query(
      "INSERT INTO clinic_branches(id,clinic_id,name,city,address,is_published) VALUES ('ffffffff-ffff-4fff-8fff-ffffffffffff',$1,'Private','City','Private address',false)",
      [clinicId],
    );
    await d.query(
      "INSERT INTO clinic_branches(id,clinic_id,name,city,address,is_published) VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',$1,'Existing public','City','Public address',true)",
      [clinicId],
    );
    await profiles.submitClinicProfile(scope);
    await profiles.reviewClinicProfile(actor, clinicId, {
      decision: "publish",
      verifiedAttributes: ["publicPhone"],
    });
    assert.equal(
      (await d.query("SELECT profile_status FROM clinics")).rows[0]
        .profile_status,
      "published",
    );
    assert.equal(
      (
        await d.query(
          "SELECT is_published FROM clinic_branches WHERE name='Private'",
        )
      ).rows[0].is_published,
      false,
      "profile approval must not publish an unrelated private branch",
    );
    assert.equal(
      (
        await d.query(
          "SELECT is_published FROM clinic_branches WHERE name='Existing public'",
        )
      ).rows[0].is_published,
      true,
    );
    assert.deepEqual(
      (await d.query("SELECT verified_attributes FROM clinics")).rows[0]
        .verified_attributes,
      ["publicPhone"],
    );
    await assert.rejects(m.resubmitClinicApplication(app.editToken, input));
    await assert.rejects(
      m.reviewClinicApplication(
        { userId: "00000000-0000-4000-8000-000000000001" },
        app.applicationId,
        { decision: "approve", slug: "x" },
      ),
    );
  } finally {
    await d.close();
  }
});
