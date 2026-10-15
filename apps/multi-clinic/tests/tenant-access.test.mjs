import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("operations enforce tenant, role, branch assignments and onboarding identity", async () => {
  const f = await fixture();
  const ops = await import("../src/lib/clinics/operations.ts");
  try {
    assert.equal((await ops.getBranch(f.owner.scope, f.branchA)).id, f.branchA);
    await assert.rejects(() => ops.getBranch(f.owner.scope, f.branchB));
    await assert.rejects(() =>
      ops.saveBranch(f.owner.scope, {
        id: f.branchB,
        name: "Changed",
        city: "تهران",
        address: "نشانی",
        timeZone: "Asia/Tehran",
      }),
    );
    assert.equal(
      (
        await f.send("branches", {
          id: f.branchB,
          name: "Changed",
          city: "تهران",
          address: "نشانی",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await f.send(
          "branches",
          { name: "Unauthorized", city: "تهران", address: "نشانی" },
          f.receptionist,
        )
      ).status,
      403,
    );
    await ops.saveBranch(f.manager.scope, {
      id: f.branchA,
      name: "شعبه اصلی",
      city: "تهران",
      address: "نشانی",
      phone: "021",
      timeZone: "Asia/Tehran",
    });
    const branches = (
      await f.d.query("SELECT * FROM clinic_branches WHERE clinic_id=$1", [f.a])
    ).rows;
    assert.equal(branches.length, 1);
    assert.equal(branches[0].is_published, false);
    assert.equal(branches[0].review_required, true);
    assert.equal(branches[0].is_profile_branch, true);
    const p = await ops.savePractitioner(f.owner.scope, {
      userId: f.doctor.id,
      displayName: "پزشک",
      specialty: "عمومی",
      branchIds: [f.branchA],
      active: true,
    });
    assert.equal(p.credentialVerified, false);
    await assert.rejects(() =>
      ops.reviewPractitionerCredential(
        f.owner.scope,
        f.a,
        p.id,
        true,
        ops.practitionerIdentityFingerprint(p),
      ),
    );
    const mfa = await import("../src/lib/auth/mfa.ts");
    const [{ id: adminId }] = (
      await f.d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows;
    const setup = await mfa.beginMfaEnrollment(adminId);
    await mfa.confirmMfaEnrollment(adminId, mfa.totpCode(setup.secret));
    const sessions = await import("../src/lib/auth/session.ts");
    const elevated = await sessions.createSession(adminId, true);
    const auth = await import("../src/lib/auth/authorization.ts");
    const req = f.mutation(
      "/test",
      {},
      `${sessions.sessionCookieName()}=${elevated.token}`,
    );
    const admin = await f.withRequest(req, () => auth.requirePlatformAdmin());
    await assert.rejects(() =>
      ops.reviewPractitionerCredential(
        admin,
        f.b,
        p.id,
        true,
        ops.practitionerIdentityFingerprint(p),
      ),
    );
    await ops.reviewPractitionerCredential(
      admin,
      f.a,
      p.id,
      true,
      ops.practitionerIdentityFingerprint(p),
    );
    assert.equal(
      (
        await f.d.query(
          "SELECT credential_verified FROM clinic_practitioners WHERE id=$1",
          [p.id],
        )
      ).rows[0].credential_verified,
      true,
    );
    await assert.rejects(() =>
      ops.savePractitioner(f.owner.scope, {
        displayName: "Wrong",
        specialty: "عمومی",
        branchIds: [f.branchB],
      }),
    );
    const s = await ops.saveService(f.owner.scope, {
      name: "ویزیت",
      durationMinutes: 30,
      branchIds: [f.branchA],
      practitionerIds: [p.id],
      bookingPolicy: "رزرو",
      cancellationPolicy: "۲۴ ساعت",
      status: "published",
    });
    // The approved redesign makes the doctor the clinic administrator.
    await ops.saveWeeklySchedule(f.doctor.scope, {
        branchId: f.branchA,
        weekday: 1,
        startMinute: 540,
        endMinute: 720,
      });
    await ops.saveWeeklySchedule(f.doctor.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      weekday: 1,
      startMinute: 540,
      endMinute: 720,
    });
    const own = await ops.listClinicOperations(f.doctor.scope);
    assert.equal(own.practitioners.length, 1);
    assert.equal(own.services[0].id, s.id);
    await assert.rejects(() =>
      ops.saveService(f.receptionist.scope, {
        name: "Unauthorized",
        durationMinutes: 30,
        branchIds: [f.branchA],
        practitionerIds: [p.id],
        bookingPolicy: "x",
        cancellationPolicy: "x",
      }),
    );
    // Composite tenant FKs reject direct cross-clinic associations as well.
    await assert.rejects(() =>
      f.d.query(
        "INSERT INTO practitioner_branches(clinic_id,practitioner_id,branch_id) VALUES ($1,$2,$3)",
        [f.a, p.id, f.branchB],
      ),
    );
    const invites =
      await import("../src/app/api/clinics/[clinicId]/staff-invitations/route.ts");
    const invite = async (role, actor = f.owner) => {
      const request = f.mutation(
        `/api/clinics/${f.a}/staff-invitations`,
        { email: `${role}@other.local`, role },
        actor.cookie,
      );
      return f.withRequest(request, () =>
        invites.POST(request, { params: Promise.resolve({ clinicId: f.a }) }),
      );
    };
    assert.equal((await invite("owner")).status, 400);
    assert.equal((await invite("platform_admin")).status, 400);
    assert.equal((await invite("manager")).status, 201);
    assert.equal((await invite("doctor", f.manager)).status, 403);
  } finally {
    await f.d.close();
  }
});
