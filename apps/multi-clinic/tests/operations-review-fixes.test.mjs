import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("branch review fixes withdraw only changed branches and preserve building search", async (t) => {
  const f = await fixture();
  const ops = await import("../src/lib/clinics/operations.ts");
  try {
    const adminId = (
      await f.d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows[0].id;
    const mfa = await import("../src/lib/auth/mfa.ts");
    const setup = await mfa.beginMfaEnrollment(adminId);
    await mfa.confirmMfaEnrollment(adminId, mfa.totpCode(setup.secret));
    const session = await import("../src/lib/auth/session.ts");
    const elevated = await session.createSession(adminId, true);
    const request = f.mutation(
      "/test",
      {},
      `${session.sessionCookieName()}=${elevated.token}`,
    );
    const auth = await import("../src/lib/auth/authorization.ts");
    const admin = await f.withRequest(request, () =>
      auth.requirePlatformAdmin(),
    );
    const extra = (
      await f.d.query(
        "INSERT INTO clinic_branches(clinic_id,name,city,address,is_published) VALUES ($1,'دیگر','تهران','ثابت',true) RETURNING id",
        [f.a],
      )
    ).rows[0].id;
    await t.test(
      "changed public identity withdraws only that branch and supports explicit reviewed republish",
      async () => {
        await ops.saveBranch(f.owner.scope, {
          id: f.branchA,
          name: "نام جدید",
          city: "تهران",
          address: "نشانی جدید",
          timeZone: "Asia/Tehran",
        });
        let branch = (
          await f.d.query("SELECT * FROM clinic_branches WHERE id=$1", [
            f.branchA,
          ])
        ).rows[0];
        assert.equal(branch.is_published, false);
        assert.equal(branch.review_required, true);
        assert.equal(
          (
            await f.d.query(
              "SELECT is_published FROM clinic_branches WHERE id=$1",
              [extra],
            )
          ).rows[0].is_published,
          true,
        );
        assert.equal(
          (
            await f.d.query("SELECT profile_status FROM clinics WHERE id=$1", [
              f.a,
            ])
          ).rows[0].profile_status,
          "published",
        );
        const reviews = await f.withRequest(request, () =>
          ops.listBranchReviews(),
        );
        const reviewed = reviews.find((x) => x.id === f.branchA);
        assert.equal(reviewed.address, "نشانی جدید");
        await assert.rejects(() =>
          ops.reviewBranchPublication(
            f.owner.scope,
            f.a,
            f.branchA,
            reviewed.reviewFingerprint,
          ),
        );
        await assert.rejects(() =>
          ops.reviewBranchPublication(
            admin,
            f.b,
            f.branchA,
            reviewed.reviewFingerprint,
          ),
        );
        const route =
          await import("../src/app/api/platform/clinics/[clinicId]/branches/[branchId]/review/route.ts");
        const send = async (cookie, fingerprint) => {
          const req = f.mutation(
            "/review",
            { expectedFingerprint: fingerprint },
            cookie,
          );
          return f.withRequest(req, () =>
            route.POST(req, {
              params: Promise.resolve({ clinicId: f.a, branchId: f.branchA }),
            }),
          );
        };
        assert.equal(
          (await send(f.owner.cookie, reviewed.reviewFingerprint)).status,
          403,
        );
        const restricted = await session.createSession(adminId, false);
        assert.equal(
          (
            await send(
              `${session.sessionCookieName()}=${restricted.token}`,
              reviewed.reviewFingerprint,
            )
          ).status,
          403,
        );
        await ops.saveBranch(f.owner.scope, {
          id: f.branchA,
          name: "نام نهایی",
          city: "تهران",
          address: "نشانی جدید",
          timeZone: "Asia/Tehran",
        });
        assert.equal(
          (
            await send(
              request.headers.get("cookie"),
              reviewed.reviewFingerprint,
            )
          ).status,
          409,
        );
        const fresh = (
          await f.withRequest(request, () => ops.listBranchReviews())
        ).find((x) => x.id === f.branchA);
        assert.equal(
          (await send(request.headers.get("cookie"), fresh.reviewFingerprint))
            .status,
          200,
        );
        branch = (
          await f.d.query("SELECT * FROM clinic_branches WHERE id=$1", [
            f.branchA,
          ])
        ).rows[0];
        assert.equal(branch.is_published, true);
        assert.equal(branch.review_required, false);
        assert.ok(
          (
            await f.d.query(
              "SELECT id FROM audit_events WHERE target_id=$1 AND action='branch.review_required'",
              [f.branchA],
            )
          ).rows.length,
        );
      },
    );
    await t.test(
      "branch-level schedule and closure payloads accept null practitioner scope",
      async () => {
        const schedule = await f.send("schedules", {
          branchId: f.branchA,
          weekday: "1",
          startTime: "09:00",
          endTime: "17:00",
        });
        assert.equal(schedule.status, 200);
        assert.equal((await schedule.json()).result.practitionerId, null);
        const closure = await f.send("exceptions", {
          branchId: f.branchA,
          kind: "closed",
          localFrom: "2026-10-20T00:00",
          localThrough: "2026-10-21T00:00",
          reason: "تعطیلی",
        });
        assert.equal(closure.status, 200);
        assert.equal((await closure.json()).result.practitionerId, null);
      },
    );
    await t.test(
      "omitted building name survives ordinary save and still matches public building search",
      async () => {
        await f.d.query(
          "UPDATE clinic_branches SET building_name='ساختمان مهر',is_published=true WHERE id=$1",
          [f.branchA],
        );
        const current = await ops.getBranch(f.owner.scope, f.branchA);
        await ops.saveBranch(f.owner.scope, {
          id: f.branchA,
          name: current.name,
          city: current.city,
          address: current.address,
          timeZone: current.timeZone,
        });
        const row = (
          await f.d.query("SELECT * FROM clinic_branches WHERE id=$1", [
            f.branchA,
          ])
        ).rows[0];
        assert.equal(row.building_name, "ساختمان مهر");
        assert.equal(row.is_published, true);
        const publicQueries = await import("../src/lib/tenancy/public.ts");
        const results =
          await publicQueries.listPublicClinicSearchResults("ساختمان مهر");
        assert.ok(results.some((x) => x.branchId === f.branchA));
      },
    );
  } finally {
    await f.d.close();
  }
});
