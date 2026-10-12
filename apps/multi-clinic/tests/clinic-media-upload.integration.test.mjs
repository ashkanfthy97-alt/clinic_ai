import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { testDatabase, mutation, withRequest } from "./helpers.mjs";
test("real media handler accepts valid near-5-MiB PNG and rejects noncanonical Base64", async () => {
  const d = await testDatabase(),
    root = await mkdtemp(join(tmpdir(), "clinic-media-large-"));
  const oldPath = process.env.MEDIA_STORAGE_PATH;
  process.env.MEDIA_STORAGE_PATH = root;
  try {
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
    const auth = await import("../src/lib/auth/session.ts"),
      session = await auth.createSession(userId),
      cookie = auth.sessionCookieName() + "=" + session.token;
    const { MAX_MEDIA_BYTES } = await import("../src/lib/media/storage.ts");
    const bytes = await sharp(randomBytes(1300 * 1300 * 3), {
      raw: { width: 1300, height: 1300, channels: 3 },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    assert.ok(
      bytes.length > MAX_MEDIA_BYTES * 0.95 && bytes.length <= MAX_MEDIA_BYTES,
      "fixture must approach configured maximum",
    );
    const route = await import(
      "../src/app/api/clinics/[clinicId]/media/route.ts"
    );
    const base64 = bytes.toString("base64");
    const upload = async (encoded, contentType = "image/png") => {
      const request = mutation(
        `/api/clinics/${clinicId}/media`,
        { base64: encoded, contentType, alt: "تصویر", decorative: false },
        cookie,
      );
      return withRequest(request, () =>
        route.POST(request, { params: Promise.resolve({ clinicId }) }),
      );
    };
    const response = await upload(base64);
    assert.equal(
      response.status,
      201,
      "valid bounded Base64 must not overflow regex stack",
    );
    const result = await response.json();
    assert.equal(result.status, "pending_review");
    assert.equal(
      (await d.query("SELECT count(*)::int AS count FROM clinic_media")).rows[0]
        .count,
      1,
    );
    assert.equal((await upload(base64 + " ")).status, 400);
    assert.equal((await upload(base64.replace(/.$/, "!"))).status, 400);
    assert.equal((await upload(base64, "image/jpeg")).status, 400);
    assert.equal(
      (await upload(Buffer.alloc(MAX_MEDIA_BYTES + 1).toString("base64")))
        .status,
      400,
    );
    assert.equal(
      (await d.query("SELECT count(*)::int AS count FROM clinic_media")).rows[0]
        .count,
      1,
    );
  } finally {
    await d.close();
    await rm(root, { recursive: true, force: true });
    if (oldPath === undefined) delete process.env.MEDIA_STORAGE_PATH;
    else process.env.MEDIA_STORAGE_PATH = oldPath;
  }
});
