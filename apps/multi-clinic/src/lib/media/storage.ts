import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
  readdir,
  stat,
} from "node:fs/promises";
import { isAbsolute, join, resolve, relative } from "node:path";
import sharp from "sharp";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  auditEvents,
  applicationMedia,
  clinicApplications,
  clinicMedia,
  clinics,
} from "@/db/schema";
import {
  assertPlatformAdmin,
  assertClinicScope,
  type PlatformAdminContext,
} from "@/lib/auth/authorization";
import type { AuthorizedClinicScope } from "@/lib/auth/authorization";
import { requireDoctorAccount } from "@/lib/platform/doctor-onboarding";
import { isUuid } from "@/lib/http";
import { lockMediaApplicant } from "./authority";
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 20,
  MAX_CLINIC_BYTES = 50 * 1024 * 1024;
const formats = {
  jpeg: { mime: "image/jpeg", extension: "jpg" },
  png: { mime: "image/png", extension: "png" },
  webp: { mime: "image/webp", extension: "webp" },
};
type MediaInput = {
  scope: AuthorizedClinicScope;
  data: Buffer;
  contentType: string;
  alt: string;
  decorative: boolean;
  replaceMediaId?: string;
};
export type PublicMedia = {
  data: Buffer;
  contentType: string;
  alt: string;
  decorative: boolean;
};
export interface ClinicMediaStorage {
  put(input: MediaInput): Promise<{ id: string }>;
  getApprovedPublic(
    clinicId: string,
    mediaId: string,
  ): Promise<PublicMedia | null>;
  delete(scope: AuthorizedClinicScope, mediaId: string): Promise<void>;
}
async function owner(scope: AuthorizedClinicScope) {
  await assertClinicScope(scope, ["owner", "doctor"]);
}
export class LocalClinicMediaStorage implements ClinicMediaStorage {
  private root: string;
  constructor(root = process.env.MEDIA_STORAGE_PATH) {
    if (!root || !isAbsolute(root)) throw new Error("Media unavailable");
    this.root = resolve(root);
    // Storage must never overlap Next public assets, including on Windows.
    const publicRoot = resolve(process.cwd(), "public");
    if (!relative(publicRoot, this.root).startsWith(".."))
      throw new Error("Unsafe storage");
  }
  private path(key: string) {
    if (!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(key))
      throw new Error("Invalid media");
    return join(this.root, "files", key);
  }
  async cleanupIncomplete() {
    await mkdir(join(this.root, "staging"), { recursive: true, mode: 0o700 });
    await mkdir(join(this.root, "files"), { recursive: true, mode: 0o700 });
    for (const name of await readdir(join(this.root, "staging"))) {
      const path = join(this.root, "staging", name);
      if ((await stat(path)).mtimeMs < Date.now() - 3600000) await unlink(path);
    }
    for (const key of await readdir(join(this.root, "files"))) {
      if (!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(key)) continue;
      const path = this.path(key);
      if ((await stat(path)).mtimeMs >= Date.now() - 3600000) continue;
      const [row] = await db
        .select({ id: clinicMedia.id })
        .from(clinicMedia)
        .where(eq(clinicMedia.storageKey, key))
        .limit(1);
      const [appRow] = !row ? await db.select({ id: applicationMedia.id }).from(applicationMedia).where(eq(applicationMedia.storageKey, key)).limit(1) : [];
      if (!row && !appRow) await unlink(path);
    }
  }
  async putApplication(input: { data: Buffer; contentType: string; alt: string }) {
    const user = await requireDoctorAccount();
    if (!input.data.length || input.data.length > MAX_MEDIA_BYTES || !input.alt.trim() || input.alt.length > 300) throw new Error("Invalid media");
    const image = sharp(input.data, { failOn: "warning", limitInputPixels: 40000000, animated: false });
    const metadata = await image.metadata();
    if (!metadata.format || !(metadata.format in formats) || (metadata.pages ?? 1) > 1) throw new Error("Invalid media");
    const format = metadata.format as keyof typeof formats, config = formats[format];
    if (input.contentType !== config.mime) throw new Error("Invalid media");
    const { data, info } = await image.rotate().toFormat(format).toBuffer({ resolveWithObject: true });
    if (!data.length || data.length > MAX_MEDIA_BYTES) throw new Error("Invalid media");
    await this.cleanupIncomplete();
    const key = randomBytes(32).toString("hex") + "." + config.extension;
    const staging = join(this.root, "staging", randomBytes(32).toString("hex") + ".tmp"), final = this.path(key);
    try {
      await writeFile(staging, data, { flag: "wx", mode: 0o600 });
      return await db.transaction(async (tx) => {
        await lockMediaApplicant(user, tx);
        const [app] = await tx.select().from(clinicApplications).where(eq(clinicApplications.applicantUserId, user.id)).for("update");
        if (!app || app.status === "approved") throw new Error("Not authorized");
        const [quota] = await tx.select({ count: sql<number>`count(*)::int`, bytes: sql<number>`coalesce(sum(${applicationMedia.byteSize}),0)::int` }).from(applicationMedia).where(eq(applicationMedia.applicationId, app.id));
        if (quota.count >= 10 || quota.bytes + data.length > 25 * 1024 * 1024) throw new Error("Media quota reached");
        const [media] = await tx.insert(applicationMedia).values({ applicationId: app.id, uploadedBy: user.id, storageKey: key, alt: input.alt.trim(), contentType: config.mime, byteSize: data.length, width: info.width, height: info.height, checksum: createHash("sha256").update(data).digest("hex") }).returning({ id: applicationMedia.id });
        await rename(staging, final);
        await tx.insert(auditEvents).values({ actorUserId: user.id, action: "application_media.uploaded", targetType: "application_media", targetId: media.id });
        return media;
      });
    } catch { await Promise.allSettled([unlink(staging), unlink(final)]); throw new Error("Media unavailable"); }
  }
  async deleteApplicationMedia(mediaId: string) {
    const user = await requireDoctorAccount();
    if (!isUuid(mediaId)) throw new Error("Invalid media");
    const key = await db.transaction(async (tx) => {
      await lockMediaApplicant(user, tx);
      const [app] = await tx.select().from(clinicApplications).where(eq(clinicApplications.applicantUserId, user.id)).for("update");
      if (!app || app.status === "approved") throw new Error("Not authorized");
      const [image] = await tx.select().from(applicationMedia).where(and(eq(applicationMedia.id, mediaId), eq(applicationMedia.applicationId, app.id))).for("update");
      if (!image) throw new Error("Not authorized");
      await tx.delete(applicationMedia).where(eq(applicationMedia.id, image.id));
      await tx.insert(auditEvents).values({ actorUserId: user.id, action: "application_media.deleted", targetType: "application_media", targetId: image.id });
      return image.storageKey;
    });
    await unlink(this.path(key)).catch(() => undefined);
  }
  async getApplicationMediaForReview(actor: PlatformAdminContext, applicationId: string, mediaId: string) {
    await assertPlatformAdmin(actor);
    if (!isUuid(applicationId) || !isUuid(mediaId)) throw new Error("Invalid media");
    const [row] = await db.select().from(applicationMedia).where(and(eq(applicationMedia.id, mediaId), eq(applicationMedia.applicationId, applicationId))).limit(1);
    if (!row) throw new Error("Not authorized");
    return { data: await readFile(this.path(row.storageKey)), contentType: row.contentType };
  }
  async getApplicationMedia(mediaId: string) {
    const user = await requireDoctorAccount();
    if (!isUuid(mediaId)) throw new Error("Invalid media");
    const [row] = await db.select({ media: applicationMedia }).from(applicationMedia).innerJoin(clinicApplications, eq(clinicApplications.id, applicationMedia.applicationId)).where(and(eq(applicationMedia.id, mediaId), eq(clinicApplications.applicantUserId, user.id))).limit(1);
    if (!row) throw new Error("Not authorized");
    return { data: await readFile(this.path(row.media.storageKey)), contentType: row.media.contentType };
  }
  async put(input: MediaInput) {
    await owner(input.scope);
    if (
      !input.data.length ||
      input.data.length > MAX_MEDIA_BYTES ||
      (!input.decorative && !input.alt.trim()) ||
      input.alt.length > 300
    )
      throw new Error("Invalid media");
    const image = sharp(input.data, {
      failOn: "warning",
      limitInputPixels: 40000000,
      animated: false,
    });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !(metadata.format in formats) ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error("Invalid media");
    const format = metadata.format as keyof typeof formats,
      config = formats[format];
    if (input.contentType !== config.mime) throw new Error("Invalid media");
    // Decode and re-encode; this strips EXIF and all untrusted embedded metadata.
    const { data, info } = await image
      .rotate()
      .toFormat(format)
      .toBuffer({ resolveWithObject: true });
    if (!data.length || data.length > MAX_MEDIA_BYTES)
      throw new Error("Invalid media");
    await this.cleanupIncomplete();
    const key = randomBytes(32).toString("hex") + "." + config.extension;
    const staging = join(
        this.root,
        "staging",
        randomBytes(32).toString("hex") + ".tmp",
      ),
      final = this.path(key);
    let replacedKey: string | null = null;
    try {
      await writeFile(staging, data, { flag: "wx", mode: 0o600 });
      const result = await db.transaction(async (tx) => {
        await assertClinicScope(input.scope, ["owner", "doctor"], tx, true);
        await tx
          .select({ id: clinics.id })
          .from(clinics)
          .where(eq(clinics.id, input.scope.clinicId))
          .for("update");
        let replaced: typeof clinicMedia.$inferSelect | undefined;
        if (input.replaceMediaId) {
          if (!isUuid(input.replaceMediaId)) throw new Error("Invalid media");
          [replaced] = await tx
            .select()
            .from(clinicMedia)
            .where(
              and(
                eq(clinicMedia.id, input.replaceMediaId),
                eq(clinicMedia.clinicId, input.scope.clinicId),
              ),
            )
            .for("update");
          if (!replaced) throw new Error("Invalid media");
        }
        const [quota] = await tx
          .select({
            count: sql<number>`count(*)::int`,
            bytes: sql<number>`coalesce(sum(${clinicMedia.byteSize}),0)::int`,
          })
          .from(clinicMedia)
          .where(eq(clinicMedia.clinicId, input.scope.clinicId));
        if (
          quota.count - (replaced ? 1 : 0) >= MAX_FILES ||
          quota.bytes - (replaced?.byteSize ?? 0) + data.length >
            MAX_CLINIC_BYTES
        )
          throw new Error("Media quota reached");
        const [media] = await tx
          .insert(clinicMedia)
          .values({
            clinicId: input.scope.clinicId,
            uploadedBy: input.scope.userId,
            storageKey: key,
            alt: input.decorative ? "" : input.alt.trim(),
            decorative: input.decorative,
            contentType: config.mime,
            byteSize: data.length,
            width: info.width,
            height: info.height,
            checksum: createHash("sha256").update(data).digest("hex"),
          })
          .returning({ id: clinicMedia.id });
        await rename(staging, final);
        if (replaced) {
          await tx.delete(clinicMedia).where(eq(clinicMedia.id, replaced.id));
          await tx
            .insert(auditEvents)
            .values({
              actorUserId: input.scope.userId,
              clinicId: input.scope.clinicId,
              action: "media.replaced",
              targetType: "clinic_media",
              targetId: replaced.id,
            });
          replacedKey = replaced.storageKey;
        }
        await tx
          .insert(auditEvents)
          .values({
            actorUserId: input.scope.userId,
            clinicId: input.scope.clinicId,
            action: "media.uploaded",
            targetType: "clinic_media",
            targetId: media.id,
            metadata: { byteSize: data.length, status: "pending_review" },
          });
        return media;
      });
      if (replacedKey)
        await unlink(this.path(replacedKey)).catch(() => undefined);
      return result;
    } catch {
      await Promise.allSettled([unlink(staging), unlink(final)]);
      throw new Error("Media unavailable");
    }
  }
  private async read(
    row: typeof clinicMedia.$inferSelect,
  ): Promise<PublicMedia> {
    return {
      data: await readFile(this.path(row.storageKey)),
      contentType: row.contentType,
      alt: row.alt,
      decorative: row.decorative,
    };
  }
  async getApprovedPublic(clinicId: string, mediaId: string) {
    if (!isUuid(clinicId) || !isUuid(mediaId)) return null;
    const [result] = await db
      .select({ media: clinicMedia })
      .from(clinicMedia)
      .innerJoin(clinics, eq(clinics.id, clinicMedia.clinicId))
      .where(
        and(
          eq(clinicMedia.id, mediaId),
          eq(clinicMedia.clinicId, clinicId),
          eq(clinicMedia.status, "approved"),
          eq(clinics.status, "active"),
          eq(clinics.profileStatus, "published"),
        ),
      )
      .limit(1);
    if (!result) return null;
    return this.read(result.media);
  }
  async getForReview(
    actor: PlatformAdminContext,
    clinicId: string,
    mediaId: string,
  ) {
    await assertPlatformAdmin(actor);
    if (!isUuid(clinicId) || !isUuid(mediaId)) throw new Error("Invalid media");
    const [row] = await db
      .select()
      .from(clinicMedia)
      .where(
        and(eq(clinicMedia.id, mediaId), eq(clinicMedia.clinicId, clinicId)),
      )
      .limit(1);
    if (!row) throw new Error("Invalid media");
    return this.read(row);
  }
  async getForOwner(scope: AuthorizedClinicScope, mediaId: string) {
    await owner(scope);
    if (!isUuid(mediaId)) throw new Error("Invalid media");
    const [row] = await db
      .select()
      .from(clinicMedia)
      .where(
        and(
          eq(clinicMedia.id, mediaId),
          eq(clinicMedia.clinicId, scope.clinicId),
        ),
      )
      .limit(1);
    if (!row) throw new Error("Invalid media");
    return this.read(row);
  }
  async delete(scope: AuthorizedClinicScope, mediaId: string) {
    await owner(scope);
    if (!isUuid(mediaId)) throw new Error("Invalid media");
    const storageKey = await db.transaction(async (tx) => {
      await assertClinicScope(scope, ["owner", "doctor"], tx, true);
      await tx
        .select({ id: clinics.id })
        .from(clinics)
        .where(eq(clinics.id, scope.clinicId))
        .for("update");
      const [row] = await tx
        .select()
        .from(clinicMedia)
        .where(
          and(
            eq(clinicMedia.id, mediaId),
            eq(clinicMedia.clinicId, scope.clinicId),
          ),
        )
        .for("update");
      if (!row) throw new Error("Invalid media");
      // Remove the public lookup before physical cleanup. Orphan files have no route.
      await tx.delete(clinicMedia).where(eq(clinicMedia.id, row.id));
      await tx
        .insert(auditEvents)
        .values({
          actorUserId: scope.userId,
          clinicId: scope.clinicId,
          action: "media.deleted",
          targetType: "clinic_media",
          targetId: row.id,
        });
      return row.storageKey;
    });
    await unlink(this.path(storageKey)).catch(() => undefined);
    await this.cleanupIncomplete();
  }
}
export async function listOwnerMedia(scope: AuthorizedClinicScope) {
  await owner(scope);
  return db
    .select({
      id: clinicMedia.id,
      alt: clinicMedia.alt,
      status: clinicMedia.status,
      decorative: clinicMedia.decorative,
      reviewReason: clinicMedia.reviewReason,
    })
    .from(clinicMedia)
    .where(eq(clinicMedia.clinicId, scope.clinicId));
}
