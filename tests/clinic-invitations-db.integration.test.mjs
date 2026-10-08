import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";
import { loadModule } from "./auth-module-harness.mjs";

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const url = new URL(testUrl);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test")) throw new Error("Invitation integration requires an isolated local *_test database");
  process.env.DATABASE_URL = testUrl;
}

test("invitation acceptance binds recipient and clinic, consumes token once, and revocation blocks reuse", { skip: !testUrl }, async () => {
  const { db } = await import("../src/db/index.ts");
  const schema = await import("../src/db/schema.ts");
  const { eq, inArray } = await import("drizzle-orm");
  const serviceModule = loadModule("../src/lib/clinic-invitations.ts", {
    "server-only": {},
    "drizzle-orm": await import("drizzle-orm"), "@/lib/clinic-invitation-rules": await import("../src/lib/clinic-invitation-rules.ts"),
    "@/lib/clinic-invitation-email": { clinicInvitationUrl: (token) => `https://clinic.example/join#${token}`, deliverClinicInvitationEmail: async () => "accepted" },
  });
  const { createClinicInvitationService } = serviceModule;
  const suffix = randomUUID().slice(0, 8);
  const now = new Date();
  const [clinicA] = await db.insert(schema.clinics).values({ slug: `invite-a-${suffix}`, name: "Synthetic invite A", status: "active" }).returning();
  const [clinicB] = await db.insert(schema.clinics).values({ slug: `invite-b-${suffix}`, name: "Synthetic invite B", status: "active" }).returning();
  const [ownerA] = await db.insert(schema.users).values({ email: `owner-a-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic owner A", role: "doctor" }).returning();
  const [ownerB] = await db.insert(schema.users).values({ email: `owner-b-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic owner B", role: "doctor" }).returning();
  const [recipient] = await db.insert(schema.users).values({ email: `receptionist-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic receptionist", role: "receptionist" }).returning();
  await db.insert(schema.clinicMemberships).values([
    { clinicId: clinicA.id, userId: ownerA.id, role: "owner", status: "active" },
    { clinicId: clinicB.id, userId: ownerB.id, role: "owner", status: "active" },
  ]);
  let sentUrl = "";
  const service = createClinicInvitationService({ db, now: () => now, appBaseUrl: "https://clinic.example", isProduction: true, sendEmail: async (_email, _role, url) => { sentUrl = url; return true; } });

  try {
    assert.equal((await service.create({ clinicId: clinicA.id, inviterUserId: ownerB.id, email: `bad-${suffix}@example.test`, role: "receptionist" })).code, "forbidden");
    const created = await service.create({ clinicId: clinicA.id, inviterUserId: ownerA.id, email: ` ${recipient.email.toUpperCase()} `, role: "receptionist" });
    assert.equal(created.ok, true);
    assert.ok(sentUrl.startsWith("https://clinic.example/join#"));
    const token = new URL(sentUrl).hash.slice(1);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [stored] = await db.select().from(schema.clinicInvitations).where(eq(schema.clinicInvitations.tokenHash, tokenHash));
    assert.equal(stored.tokenHash, tokenHash);
    assert.notEqual(stored.tokenHash, token);
    assert.equal((await service.preview(token)).email, undefined);

    assert.equal((await service.accept({ token, existingUserId: ownerB.id })).code, "recipient_mismatch");
    const accepted = await service.accept({ token, existingUserId: recipient.id });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.clinicId, clinicA.id);
    assert.equal((await service.accept({ token, existingUserId: recipient.id })).code, "invalid_invitation");
    const [membership] = await db.select().from(schema.clinicMemberships).where(eq(schema.clinicMemberships.userId, recipient.id));
    assert.equal(membership.clinicId, clinicA.id);
    assert.equal(membership.role, "receptionist");

    const revoked = await service.create({ clinicId: clinicA.id, inviterUserId: ownerA.id, email: `revoke-${suffix}@example.test`, role: "doctor" });
    assert.equal(revoked.ok, true);
    const revokedToken = new URL(sentUrl).hash.slice(1);
    assert.equal((await service.revoke({ clinicId: clinicA.id, invitationId: revoked.invitationId, actorId: ownerA.id })).ok, true);
    assert.equal((await service.accept({ token: revokedToken, fullName: "Synthetic new", passwordHash: "synthetic" })).code, "invalid_invitation");

    const expires = await service.create({ clinicId: clinicA.id, inviterUserId: ownerA.id, email: `expires-${suffix}@example.test`, role: "doctor" });
    assert.equal(expires.ok, true);
    const expiresToken = new URL(sentUrl).hash.slice(1);

    const nowBeforeExpiry = now.getTime();
    now.setTime(nowBeforeExpiry + 8 * 24 * 60 * 60 * 1000);
    assert.equal((await service.preview(expiresToken)).ok, false);
  } finally {
    await db.delete(schema.auditLog).where(inArray(schema.auditLog.clinicId, [clinicA.id, clinicB.id]));
    await db.delete(schema.clinicInvitations).where(inArray(schema.clinicInvitations.clinicId, [clinicA.id, clinicB.id]));
    await db.delete(schema.clinicMemberships).where(inArray(schema.clinicMemberships.userId, [ownerA.id, ownerB.id, recipient.id]));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerA.id, ownerB.id, recipient.id]));
    await db.delete(schema.clinics).where(inArray(schema.clinics.id, [clinicA.id, clinicB.id]));
    await db.$client.end();
  }
});
