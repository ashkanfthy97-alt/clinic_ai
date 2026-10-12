import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("revocation rejects held scope and subsequent authenticated operations immediately", async () => {
  const f = await fixture();
  const ops = await import("../src/lib/clinics/operations.ts");
  try {
    await ops.listClinicOperations(f.manager.scope);
    await ops.revokeClinicMembership(f.owner.scope, f.manager.id);
    await assert.rejects(() => ops.listClinicOperations(f.manager.scope));
    await assert.rejects(() =>
      ops.saveBranch(f.manager.scope, {
        id: f.branchA,
        name: "Denied",
        city: "تهران",
        address: "نشانی",
      }),
    );
    const req = f.mutation("/test", {}, f.manager.cookie);
    await assert.rejects(() =>
      f.withRequest(req, () => f.requireClinicMembership(f.a, ["manager"])),
    );
    assert.equal(
      (
        await f.send(
          "branches",
          { id: f.branchA, name: "Denied", city: "تهران", address: "نشانی" },
          f.manager,
        )
      ).status,
      403,
    );
    await assert.rejects(() =>
      ops.revokeClinicMembership(f.owner.scope, f.owner.id),
    );
    // Still-valid membership is insufficient if its session or account is revoked.
    await f.d.query("UPDATE sessions SET revoked_at=now() WHERE user_id=$1", [
      f.receptionist.id,
    ]);
    await assert.rejects(() => ops.listClinicOperations(f.receptionist.scope));
  } finally {
    await f.d.close();
  }
});
