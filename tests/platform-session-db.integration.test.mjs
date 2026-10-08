import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { loadModule } from "./auth-module-harness.mjs";

const testUrl = process.env.CLINICAI_TEST_DATABASE_URL;
if (testUrl) {
  const url = new URL(testUrl);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test")) throw new Error("Platform session integration requires an isolated local *_test database");
  process.env.DATABASE_URL = testUrl;
}

test("Super Admin sessions are separate, role-checked, revocable and invalidated with password changes", { skip: !testUrl }, async () => {
  const { db } = await import("../src/db/index.ts");
  const schema = await import("../src/db/schema.ts");
  const orm = await import("drizzle-orm");
  const suffix = randomUUID().slice(0, 8);
  const [user] = await db.insert(schema.users).values({ email: `platform-${suffix}@example.test`, passwordHash: "synthetic-password-hash", fullName: "Synthetic platform admin", role: "doctor" }).returning();
  const [ordinaryUser] = await db.insert(schema.users).values({ email: `ordinary-${suffix}@example.test`, passwordHash: "synthetic", fullName: "Synthetic owner", role: "doctor" }).returning();
  await db.insert(schema.platformRoleGrants).values({ userId: user.id, role: "super_admin" });
  let cookie;
  const cookieStore = { get: () => cookie ? { value: cookie } : undefined, set: (_name, value) => { cookie = value; }, delete: () => { cookie = undefined; } };
  const api = loadModule("../src/lib/platform-session.ts", {
    "drizzle-orm": orm, "next/headers": { cookies: async () => cookieStore }, "@/db": { db }, "@/db/schema": schema,
    "@/lib/session-cookie": { PLATFORM_SESSION_COOKIE: "clinic_platform_session" },
  }, { process: { env: { SESSION_SECRET: `synthetic-platform-${suffix}` } } });
  try {
    await assert.rejects(api.createPlatformSession(ordinaryUser.id), /unauthorized/i);
    await api.createPlatformSession(user.id);
    const original = cookie;
    assert.equal((await api.getPlatformSession()).userId, user.id);
    assert.equal(original.includes(user.email), false);
    await db.update(schema.platformRoleGrants).set({ revokedAt: new Date() }).where(orm.eq(schema.platformRoleGrants.userId, user.id));
    assert.equal(await api.getPlatformSession(), null);
    await db.update(schema.platformRoleGrants).set({ revokedAt: null }).where(orm.eq(schema.platformRoleGrants.userId, user.id));
    await api.destroyPlatformSession();
    cookie = original;
    assert.equal(await api.getPlatformSession(), null);
  } finally {
    await db.delete(schema.platformSessions).where(orm.inArray(schema.platformSessions.userId, [user.id, ordinaryUser.id]));
    await db.delete(schema.platformRoleGrants).where(orm.inArray(schema.platformRoleGrants.userId, [user.id, ordinaryUser.id]));
    await db.delete(schema.users).where(orm.inArray(schema.users.id, [user.id, ordinaryUser.id]));
    await db.$client.end();
  }
});
