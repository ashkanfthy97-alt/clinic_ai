import test from "node:test";
import assert from "node:assert/strict";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
import sharp from "sharp";
import { mkdtemp, rm, readdir, writeFile, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("media rejects hostile content and serves approved media only in its published clinic", async () => {
  const d = await testDatabase(),
    root = await mkdtemp(join(tmpdir(), "clinic-media-"));
  try {
    const m = await import("../src/lib/media/storage.ts");
    assert.equal(typeof m.LocalClinicMediaStorage, "function");
    const storage = new m.LocalClinicMediaStorage(root);
    const [{ id: userId }] = (
      await d.query(
        "INSERT INTO users(email,display_name) VALUES ('owner@test.local','Owner') RETURNING id",
      )
    ).rows;
    const [{ id: clinicId }] = (
      await d.query(
        "INSERT INTO clinics(slug,name,treatment_category,status) VALUES ('clinic','Clinic','General','active') RETURNING id",
      )
    ).rows;
    await d.query(
      "INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES ($1,$2,'owner')",
      [clinicId, userId],
    );
    const auth = await import("../src/lib/auth/session.ts");
    const session = await auth.createSession(userId);
    const cookie = auth.sessionCookieName() + "=" + session.token;
    const { requireClinicMembership } = await import("../src/lib/auth/authorization.ts");
    const scope = await withRequest(new Request("http://localhost:3100", { headers: { cookie } }), () => requireClinicMembership(clinicId, ["owner"]));
    const data = await sharp({
      create: { width: 12, height: 10, channels: 3, background: "red" },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Artist: "private" } } })
      .toBuffer();
    const input = {
      scope,
      data,
      contentType: "image/jpeg",
      alt: "تصویر",
      decorative: false,
    };
    await assert.rejects(storage.put({ ...input, contentType: "image/png" }));
    await assert.rejects(
      storage.put({ ...input, data: Buffer.alloc(5242881) }),
    );
    await assert.rejects(
      storage.put({ ...input, data: Buffer.from("not an image") }),
    );
    await assert.rejects(
      storage.put({
        ...input,
        scope: { ...scope, clinicId: "00000000-0000-4000-8000-000000000001" },
      }),
    );
    const media = await storage.put(input);
    const row = (await d.query("SELECT * FROM clinic_media")).rows[0];
    assert.match(row.storage_key, /^[a-f0-9]{64}\.jpg$/);
    const preview = await storage.getForOwner(scope, media.id);
    assert.equal((await sharp(preview.data).metadata()).exif, undefined);
    assert.equal(await storage.getApprovedPublic(clinicId, media.id), null);
    assert.equal(
      await storage.getApprovedPublic(clinicId, row.storage_key),
      null,
    );
    await d.query("UPDATE clinic_media SET status='approved'");
    assert.equal(await storage.getApprovedPublic(clinicId, media.id), null);
    await d.exec("UPDATE clinics SET profile_status='published'");
    assert.ok(await storage.getApprovedPublic(clinicId, media.id));
    process.env.MEDIA_STORAGE_PATH = root;
    const publicRoute = await import(
      "../src/app/api/clinics/[clinicId]/media/[mediaId]/route.ts"
    );
    const context = {
      params: Promise.resolve({ clinicId, mediaId: media.id }),
    };
    const publicResponse = await publicRoute.GET(
      new Request("http://localhost:3100"),
      context,
    );
    assert.equal(publicResponse.status, 200);
    assert.equal(
      publicResponse.headers.get("x-content-type-options"),
      "nosniff",
    );
    assert.equal(publicResponse.headers.get("cache-control"), "no-store");
    assert.equal(publicResponse.headers.get("content-type"), "image/jpeg");
    const privateRoute = await import(
      "../src/app/api/clinics/[clinicId]/media/[mediaId]/preview/route.ts"
    );
    assert.equal(
      (
        await withRequest(new Request("http://localhost:3100"), () =>
          privateRoute.GET(new Request("http://localhost:3100"), context),
        )
      ).status,
      404,
    );
    const privateRequest = new Request("http://localhost:3100", {
      headers: { cookie },
    });
    const privateResponse = await withRequest(privateRequest, () =>
      privateRoute.GET(privateRequest, context),
    );
    assert.equal(privateResponse.status, 200);
    assert.equal(
      privateResponse.headers.get("cache-control"),
      "private, no-store",
    );
    const uploadRoute = await import(
      "../src/app/api/clinics/[clinicId]/media/route.ts"
    );
    for (let attempt = 0; attempt < 31; attempt++) {
      const request = mutation(
        "/api/clinics/" + clinicId + "/media",
        { action: "delete", mediaId: "wrong" },
        cookie,
      );
      const response = await withRequest(request, () =>
        uploadRoute.POST(request, { params: Promise.resolve({ clinicId }) }),
      );
      assert.equal(response.status, attempt < 30 ? 400 : 429);
    }

    assert.equal(
      await storage.getApprovedPublic(
        "00000000-0000-4000-8000-000000000001",
        media.id,
      ),
      null,
    );
    await d.exec("UPDATE clinic_media SET status='rejected'");
    assert.equal(await storage.getApprovedPublic(clinicId, media.id), null);
    for (let i = 1; i < 20; i++) await storage.put(input);
    await assert.rejects(storage.put(input));
    const target = (
      await d.query("SELECT id FROM clinic_media WHERE id<>$1 LIMIT 1", [
        media.id,
      ])
    ).rows[0];
    await storage.put({ ...input, replaceMediaId: target.id });
    assert.equal(
      (await d.query("SELECT id FROM clinic_media WHERE id=$1", [target.id]))
        .rows.length,
      0,
    );
    await storage.delete(scope, media.id);
    assert.equal((await d.query("SELECT * FROM clinic_media")).rows.length, 19);
    assert.equal(
      JSON.stringify(
        (await d.query("SELECT * FROM audit_events")).rows,
      ).includes("private"),
      false,
    );
    const stale = join(root, "staging", "stale.tmp");
    await writeFile(stale, "partial");
    await utimes(stale, new Date(0), new Date(0));
    await storage.cleanupIncomplete();
    assert.equal((await readdir(join(root, "staging"))).length, 0);
    assert.equal(
      (await readdir(join(root, "files"))).length,
      19,
      "rollback, replacement and deletion leave no file leaks",
    );
    // Deterministically change authority after the public preflight succeeds,
    // immediately before the mutation transaction starts. This exercises the
    // real PGlite query path; PostgreSQL lock interleavings remain native tests.
    const { db } = await import("../src/db/client.ts");
    const transaction = db.transaction;
    const remaining = (await d.query("SELECT id FROM clinic_media LIMIT 1")).rows[0].id;
    const revocations = [
      ["membership", "UPDATE clinic_memberships SET active=false", "UPDATE clinic_memberships SET active=true"],
      ["role", "UPDATE clinic_memberships SET role='receptionist'", "UPDATE clinic_memberships SET role='owner'"],
      ["session", "UPDATE sessions SET revoked_at=now()", "UPDATE sessions SET revoked_at=NULL"],
      ["account", "UPDATE users SET disabled_at=now()", "UPDATE users SET disabled_at=NULL"],
      ["clinic", "UPDATE clinics SET status='suspended'", "UPDATE clinics SET status='active'"],
    ];
    for (const operation of ["put", "delete"]) {
      for (const [label, revoke, restore] of revocations) {
        let entered = false;
        db.transaction = async (...args) => {
          entered = true;
          await d.exec(revoke);
          return transaction.apply(db, args);
        };
        try {
          await assert.rejects(operation === "put" ? storage.put(input) : storage.delete(scope, remaining), `${operation} must reject revoked ${label}`);
          assert.equal(entered, true, "revocation must occur after preflight");
          assert.equal((await d.query("SELECT count(*)::int AS count FROM clinic_media")).rows[0].count, 19);
          assert.equal((await readdir(join(root, "files"))).length, 19);
          assert.equal((await readdir(join(root, "staging"))).length, 0);
        } finally {
          db.transaction = transaction;
          await d.exec(restore);
        }
      }
    }
  } finally {
    await d.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("crop preserves a bounded square and supports keyboard slider positions", async () => {
  const { cropRectangle } = await import("../src/lib/media/crop.ts");
  assert.deepEqual(cropRectangle(1000, 600, 2, 100, 50), {
    x: 700,
    y: 150,
    size: 300,
  });
  assert.throws(() => cropRectangle(0, 600, 1, 50, 50));
});
