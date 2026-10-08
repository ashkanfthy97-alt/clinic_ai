import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const url = new URL(testUrl);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test")) throw new Error("Platform bootstrap integration requires a local *_test database");
  process.env.DATABASE_URL = testUrl;
}

test("Super Admin bootstrap is one-time and only targets an active clinic owner explicitly named by email", { skip: !testUrl }, async () => {
  const { db } = await import("../src/db/index.ts");
  const schema = await import("../src/db/schema.ts");
  const { eq, inArray } = await import("drizzle-orm");
  const { bootstrapFirstPlatformAdmin } = await import("../src/lib/platform-bootstrap.ts");
  const suffix = randomUUID().slice(0, 8);
  const preexistingGrants = await db.select({ id: schema.platformRoleGrants.id }).from(schema.platformRoleGrants).limit(1);
  const [clinic] = await db.insert(schema.clinics).values({ slug: `admin-test-${suffix}`, name: "Synthetic admin clinic", status: "active" }).returning();
  const [owner] = await db.insert(schema.users).values({ email: `owner-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic owner", role: "doctor" }).returning();
  const [otherOwner] = await db.insert(schema.users).values({ email: `other-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Other owner", role: "doctor" }).returning();
  const [receptionist] = await db.insert(schema.users).values({ email: `reception-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic receptionist", role: "receptionist" }).returning();
  await db.insert(schema.clinicMemberships).values([
    { clinicId: clinic.id, userId: owner.id, role: "owner", status: "active" },
    { clinicId: clinic.id, userId: otherOwner.id, role: "owner", status: "active" },
    { clinicId: clinic.id, userId: receptionist.id, role: "receptionist", status: "active" },
  ]);

  try {
    if (preexistingGrants.length === 0) assert.equal((await bootstrapFirstPlatformAdmin(db, receptionist.email)).code, "not_eligible");
    else assert.equal((await bootstrapFirstPlatformAdmin(db, receptionist.email)).code, "already_initialized");
    const created = preexistingGrants.length === 0 ? await bootstrapFirstPlatformAdmin(db, owner.email) : { ok: false, code: "already_initialized" };
    assert.equal(created.ok, true);
    const [grant] = await db.select().from(schema.platformRoleGrants).where(eq(schema.platformRoleGrants.userId, owner.id));
    assert.equal(grant.role, "super_admin");
    assert.equal(grant.grantedByUserId, null);
    assert.equal((await bootstrapFirstPlatformAdmin(db, otherOwner.email)).code, "already_initialized");
    assert.equal((await db.select().from(schema.platformRoleGrants).where(inArray(schema.platformRoleGrants.userId, [owner.id, otherOwner.id, receptionist.id]))).length, 1);
    const [audit] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "platform.admin.bootstrap"));
    assert.equal(audit.actorId, owner.id);
    assert.equal(audit.diff.includes(owner.email), false);
  } finally {
    await db.delete(schema.auditLog).where(eq(schema.auditLog.clinicId, clinic.id));
    await db.delete(schema.auditLog).where(inArray(schema.auditLog.actorId, [owner.id, otherOwner.id, receptionist.id]));
    await db.delete(schema.platformRoleGrants).where(inArray(schema.platformRoleGrants.userId, [owner.id, otherOwner.id, receptionist.id]));
    await db.delete(schema.clinicMemberships).where(inArray(schema.clinicMemberships.userId, [owner.id, otherOwner.id, receptionist.id]));
    await db.delete(schema.users).where(inArray(schema.users.id, [owner.id, otherOwner.id, receptionist.id]));
    await db.delete(schema.clinics).where(eq(schema.clinics.id, clinic.id));
    await db.$client.end();
  }
});
