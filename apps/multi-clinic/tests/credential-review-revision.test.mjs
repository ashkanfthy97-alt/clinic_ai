import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fixture } from "./operations-fixture.mjs";
const fingerprint = (p) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        p.clinicId,
        p.id,
        p.identityRevision ?? 0,
        p.userId,
        p.displayName,
        p.specialty,
      ]),
    )
    .digest("hex");
test("credential approvals reject stale reviewed identities and saves cannot restore concurrent revocation", async (t) => {
  const f = await fixture();
  const ops = await import("../src/lib/clinics/operations.ts");
  try {
    const id = (
      await f.d.query(
        "INSERT INTO users(email,display_name,platform_role) VALUES ('admin@test.local','Admin','platform_admin') RETURNING id",
      )
    ).rows[0].id;
    const mfa = await import("../src/lib/auth/mfa.ts");
    const setup = await mfa.beginMfaEnrollment(id);
    await mfa.confirmMfaEnrollment(id, mfa.totpCode(setup.secret));
    const session = await import("../src/lib/auth/session.ts");
    const elevated = await session.createSession(id, true);
    const auth = await import("../src/lib/auth/authorization.ts");
    const request = f.mutation(
      "/test",
      {},
      `${session.sessionCookieName()}=${elevated.token}`,
    );
    const admin = await f.withRequest(request, () =>
      auth.requirePlatformAdmin(),
    );
    const input = {
      userId: f.doctor.id,
      displayName: "پزشک الف",
      specialty: "عمومی",
      branchIds: [f.branchA],
    };
    let p = await ops.savePractitioner(f.owner.scope, input);
    await t.test(
      "stale approval fails after identity edit even if identity is later restored",
      async () => {
        const reviewed = fingerprint(p);
        await ops.reviewPractitionerCredential(
          admin,
          f.a,
          p.id,
          true,
          reviewed,
        );
        p = await ops.savePractitioner(f.owner.scope, {
          ...input,
          id: p.id,
          displayName: "پزشک ب",
        });
        await assert.rejects(() =>
          ops.reviewPractitionerCredential(admin, f.a, p.id, true, reviewed),
        );
        const route =
          await import("../src/app/api/platform/clinics/[clinicId]/practitioners/[practitionerId]/review/route.ts");
        const req = f.mutation(
          "/review",
          { verified: "true", expectedIdentityFingerprint: reviewed },
          request.headers.get("cookie"),
        );
        assert.equal(
          (
            await f.withRequest(req, () =>
              route.POST(req, {
                params: Promise.resolve({
                  clinicId: f.a,
                  practitionerId: p.id,
                }),
              }),
            )
          ).status,
          409,
        );
        p = await ops.savePractitioner(f.owner.scope, { ...input, id: p.id });
        await assert.rejects(() =>
          ops.reviewPractitionerCredential(admin, f.a, p.id, true, reviewed),
        );
        assert.equal(p.credentialVerified, false);
        const reviews = await f.withRequest(request, () =>
          ops.listPractitionerReviews(),
        );
        assert.equal(
          reviews.find((x) => x.id === p.id).identityFingerprint,
          fingerprint(p),
        );
        await ops.reviewPractitionerCredential(
          admin,
          f.a,
          p.id,
          true,
          fingerprint(p),
        );
      },
    );
    await t.test(
      "a stale concurrent owner save never writes a cached true verification",
      async () => {
        // PGlite has a single connection. Interleave a real write after the save's
        // read to model the old stale-read race, and independently inspect row locking.
        p = await ops.savePractitioner(f.owner.scope, { ...input, id: p.id });
        await ops.reviewPractitionerCredential(
          admin,
          f.a,
          p.id,
          true,
          fingerprint(p),
        );
        const pool = globalThis.networkHealthPool,
          query = pool.query;
        let injected = false;
        const reads = [];
        pool.query = async (config, values) => {
          const sql = typeof config === "string" ? config : config.text;
          const result = await query(config, values);
          if (
            /^select /i.test(sql) &&
            /from "clinic_practitioners"/i.test(sql)
          ) {
            reads.push(sql);
            if (!injected) {
              injected = true;
              await f.d.query(
                "UPDATE clinic_practitioners SET credential_verified=false WHERE id=$1",
                [p.id],
              );
            }
          }
          return result;
        };
        try {
          p = await ops.savePractitioner(f.owner.scope, { ...input, id: p.id });
        } finally {
          pool.query = query;
        }
        assert.equal(injected, true);
        assert.equal(p.credentialVerified, false);
        assert.ok(reads.some((sql) => /for update/i.test(sql)));
      },
    );
  } finally {
    await f.d.close();
  }
});
