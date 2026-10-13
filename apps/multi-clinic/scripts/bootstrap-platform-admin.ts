import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";

async function main() {
  config({ path: ".env.local", quiet: true });

  const [{ db, pool }, { auditEvents, users }, { hashPassword }, { normalizeEmail, boundedText }] = await Promise.all([
    import("../src/db/client"),
    import("../src/db/schema"),
    import("../src/lib/auth/password"),
    import("../src/lib/http"),
  ]);

  const email = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const displayName = boundedText(process.env.BOOTSTRAP_ADMIN_NAME, 160);

  try {
    if (!email || !password || password.length < 12 || password.length > 128 || !displayName) {
      throw new Error("Bootstrap configuration invalid");
    }
    const passwordHash = await hashPassword(password);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(73219011, 1)`);
      const admins = await tx
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.platformRole, "platform_admin"));
      if (admins.some((admin) => admin.email === email)) return "already_bootstrapped" as const;
      if (admins.length > 0) throw new Error("Platform administrator already exists");

      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (existing) throw new Error("Bootstrap identity already exists");
      const [created] = await tx
        .insert(users)
        .values({ email, displayName, passwordHash, platformRole: "platform_admin" })
        .returning({ id: users.id });
      await tx.insert(auditEvents).values({
        actorUserId: created.id,
        action: "platform_admin.bootstrapped",
        targetType: "user",
        targetId: created.id,
        metadata: { method: "server_cli" },
      });
      return "created" as const;
    });
    process.stdout.write(result === "created" ? "Platform administrator bootstrapped.\n" : "Platform administrator already bootstrapped.\n");
  } catch {
    process.stderr.write("Platform administrator bootstrap failed. Verify configuration and database state.\n");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
