import { parseInsuranceContracts } from "@/lib/insurance";
import "server-only";
import { and, eq, inArray, isNull, desc } from "drizzle-orm";
import { db } from "@/db/client";
import {
  auditEvents,
  clinicBranches,
  clinicMedia,
  clinicMemberships,
  clinics,
  staffInvites,
} from "@/db/schema";
import {
  assertPlatformAdmin,
  AuthorizationError,
  requirePlatformAdmin,
  type AuthorizedClinicScope,
  type PlatformAdminContext,
} from "@/lib/auth/authorization";
import { boundedText } from "@/lib/http";
import { lockMediaAdmin } from "@/lib/media/authority";
const verifiedFields = [
  "name",
  "treatmentCategory",
  "publicPhone",
  "publicAddress",
  "languages",
  "amenities",
];
function list(value: unknown) {
  if (typeof value !== "string" || value.length > 1000)
    throw new Error("Invalid list");
  const items = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length > 20 || items.some((s) => s.length > 80))
    throw new Error("Invalid list");
  return [...new Set(items)];
}
async function owner(scope: AuthorizedClinicScope) {
  const [row] = await db
    .select({ id: clinicMemberships.id })
    .from(clinicMemberships)
    .innerJoin(clinics, eq(clinics.id, clinicMemberships.clinicId))
    .where(
      and(
        eq(clinicMemberships.clinicId, scope.clinicId),
        eq(clinicMemberships.userId, scope.userId),
        inArray(clinicMemberships.role, ["owner", "doctor"]),
        eq(clinicMemberships.active, true),
        eq(clinics.status, "active"),
      ),
    )
    .limit(1);
  if (!row) throw new AuthorizationError();
}
export async function saveClinicProfile(
  scope: AuthorizedClinicScope,
  body: Record<string, unknown>,
) {
  await owner(scope);
  const name = boundedText(body.name, 160),
    description = boundedText(body.description, 1500),
    publicPhone = boundedText(body.publicPhone, 40),
    publicAddress = boundedText(body.publicAddress, 300),
    branchName = boundedText(body.branchName, 160),
    city = boundedText(body.city, 100),
    branchAddress = boundedText(body.branchAddress, 300);
  if (
    !name ||
    !description ||
    !publicPhone ||
    !publicAddress ||
    !branchName ||
    !city ||
    !branchAddress
  )
    throw new Error("Invalid profile");
  const languages = list(body.languages ?? ""),
    amenities = list(body.amenities ?? "");
  let faq: Array<{ question: string; answer: string }>;
  try {
    const raw = JSON.parse(String(body.faq ?? "[]"));
    if (!Array.isArray(raw) || raw.length > 20) throw new Error();
    faq = raw.map((item) => {
      const question = boundedText(item?.question, 200),
        answer = boundedText(item?.answer, 1000);
      if (!question || !answer) throw new Error();
      return { question, answer };
    });
  } catch {
    throw new Error("Invalid FAQ");
  }
  await db.transaction(async (tx) => {
    const [clinic] = await tx
      .select()
      .from(clinics)
      .where(eq(clinics.id, scope.clinicId))
      .for("update");
    if (!clinic || clinic.profileStatus === "suspended")
      throw new Error("Profile unavailable");
    await tx
      .update(clinics)
      .set({
        name,
        description,
        publicPhone,
        publicAddress,
        languages,
        amenities,
        faq,
        insuranceContracts: body.insuranceContracts === undefined ? clinic.insuranceContracts : parseInsuranceContracts(body.insuranceContracts),
        profileStatus: "draft",
        verifiedAttributes: [],
        profileReviewReason: null,
        updatedAt: new Date(),
      })
      .where(eq(clinics.id, scope.clinicId));
    const [branch] = await tx
      .select()
      .from(clinicBranches)
      .where(
        and(
          eq(clinicBranches.clinicId, scope.clinicId),
          eq(clinicBranches.isProfileBranch, true),
        ),
      )
      .limit(1);
    const values = {
      name: branchName,
      city,
      address: branchAddress,
      isPublished: false,
    };
    if (branch)
      await tx
        .update(clinicBranches)
        .set(values)
        .where(eq(clinicBranches.id, branch.id));
    else
      await tx
        .insert(clinicBranches)
        .values({ ...values, clinicId: scope.clinicId, isProfileBranch: true });
    await tx.insert(auditEvents).values({
      actorUserId: scope.userId,
      clinicId: scope.clinicId,
      action: "profile.saved",
      targetType: "clinic",
      targetId: scope.clinicId,
    });
  });
}
export async function submitClinicProfile(scope: AuthorizedClinicScope) {
  await owner(scope);
  await db.transaction(async (tx) => {
    const [clinic] = await tx
      .select()
      .from(clinics)
      .where(eq(clinics.id, scope.clinicId))
      .for("update");
    const [branch] = await tx
      .select()
      .from(clinicBranches)
      .where(
        and(
          eq(clinicBranches.clinicId, scope.clinicId),
          eq(clinicBranches.isProfileBranch, true),
        ),
      )
      .limit(1);
    if (
      !clinic ||
      !["draft", "changes_requested"].includes(clinic.profileStatus) ||
      !clinic.description ||
      !clinic.publicPhone ||
      !branch
    )
      throw new Error("Profile incomplete");
    await tx
      .update(clinics)
      .set({ profileStatus: "pending_review", updatedAt: new Date() })
      .where(eq(clinics.id, scope.clinicId));
    await tx.insert(auditEvents).values({
      actorUserId: scope.userId,
      clinicId: scope.clinicId,
      action: "profile.submitted",
      targetType: "clinic",
      targetId: scope.clinicId,
    });
  });
}
export async function reviewClinicProfile(
  actor: PlatformAdminContext,
  clinicId: string,
  input: {
    decision: "publish" | "request_changes" | "suspend";
    reason?: string;
    verifiedAttributes?: string[];
  },
) {
  await assertPlatformAdmin(actor);
  const reason =
    input.decision !== "publish" ? boundedText(input.reason, 1000) : null;
  if (
    !["publish", "request_changes", "suspend"].includes(input.decision) ||
    (input.decision !== "publish" && !reason)
  )
    throw new Error("Invalid review");
  const verified = input.verifiedAttributes ?? [];
  if (verified.some((v) => !verifiedFields.includes(v)))
    throw new Error("Invalid verified attribute");
  await db.transaction(async (tx) => {
    await lockMediaAdmin(actor, tx);
    const [clinic] = await tx
      .select()
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .for("update");
    if (
      !clinic ||
      clinic.status !== "active" ||
      (input.decision !== "suspend" &&
        clinic.profileStatus !== "pending_review")
    )
      throw new Error("Invalid review");
    const [branch] = await tx
      .select()
      .from(clinicBranches)
      .where(
        and(
          eq(clinicBranches.clinicId, clinicId),
          eq(clinicBranches.isProfileBranch, true),
        ),
      )
      .limit(1);
    if (
      input.decision === "publish" &&
      (!branch || !clinic.description || !clinic.publicPhone)
    )
      throw new Error("Profile incomplete");
    await tx
      .update(clinics)
      .set({
        profileStatus:
          input.decision === "publish"
            ? "published"
            : input.decision === "suspend"
              ? "suspended"
              : "changes_requested",
        profileReviewReason: reason,
        verifiedAttributes: input.decision === "publish" ? verified : [],
        updatedAt: new Date(),
      })
      .where(eq(clinics.id, clinicId));
    await tx
      .update(clinicBranches)
      .set({ isPublished: input.decision === "publish" })
      .where(
        and(
          eq(clinicBranches.clinicId, clinicId),
          eq(clinicBranches.isProfileBranch, true),
        ),
      );
    await tx.insert(auditEvents).values({
      actorUserId: actor.userId,
      clinicId,
      action: `profile.${input.decision}`,
      targetType: "clinic",
      targetId: clinicId,
    });
  });
}
export async function reviewClinicMedia(
  actor: PlatformAdminContext,
  clinicId: string,
  mediaId: string,
  decision: "approve" | "reject",
  reason?: string,
) {
  await assertPlatformAdmin(actor);
  if (
    !["approve", "reject"].includes(decision) ||
    (decision === "reject" && !boundedText(reason, 1000))
  )
    throw new Error("Invalid review");
  await db.transaction(async (tx) => {
    await lockMediaAdmin(actor, tx);
    const [media] = await tx
      .select()
      .from(clinicMedia)
      .where(
        and(eq(clinicMedia.id, mediaId), eq(clinicMedia.clinicId, clinicId)),
      )
      .for("update");
    if (!media || media.status !== "pending_review")
      throw new Error("Invalid review");
    await tx
      .update(clinicMedia)
      .set({
        status: decision === "approve" ? "approved" : "rejected",
        reviewReason: decision === "reject" ? reason : null,
      })
      .where(eq(clinicMedia.id, media.id));
    await tx.insert(auditEvents).values({
      actorUserId: actor.userId,
      clinicId,
      action: `media.${decision}`,
      targetType: "clinic_media",
      targetId: media.id,
    });
  });
}
export async function listPlatformReviews() {
  await requirePlatformAdmin();
  const profiles = await db
    .select({
      id: clinics.id,
      name: clinics.name,
      description: clinics.description,
      publicPhone: clinics.publicPhone,
      publicAddress: clinics.publicAddress,
      languages: clinics.languages,
      amenities: clinics.amenities,
      faq: clinics.faq,
    })
    .from(clinics)
    .where(eq(clinics.profileStatus, "pending_review"))
    .limit(100);
  return {
    profiles: await Promise.all(
      profiles.map(async (profile) => {
        const [branch] = await db
          .select({
            name: clinicBranches.name,
            city: clinicBranches.city,
            address: clinicBranches.address,
          })
          .from(clinicBranches)
          .where(
            and(
              eq(clinicBranches.clinicId, profile.id),
              eq(clinicBranches.isProfileBranch, true),
            ),
          )
          .limit(1);
        return { ...profile, branch: branch ?? null };
      }),
    ),
    media: await db
      .select({
        id: clinicMedia.id,
        clinicId: clinicMedia.clinicId,
        name: clinics.name,
        alt: clinicMedia.alt,
      })
      .from(clinicMedia)
      .innerJoin(clinics, eq(clinics.id, clinicMedia.clinicId))
      .where(eq(clinicMedia.status, "pending_review"))
      .limit(100),
    invites: await db
      .select({
        id: staffInvites.id,
        clinicId: staffInvites.clinicId,
        email: staffInvites.email,
      })
      .from(staffInvites)
      .where(
        and(
          eq(staffInvites.role, "owner"),
          isNull(staffInvites.acceptedAt),
          isNull(staffInvites.revokedAt),
        ),
      )
      .orderBy(desc(staffInvites.createdAt))
      .limit(100),
  };
}
export async function listPublicMedia(clinicId: string) {
  return db
    .select({
      id: clinicMedia.id,
      alt: clinicMedia.alt,
      decorative: clinicMedia.decorative,
    })
    .from(clinicMedia)
    .innerJoin(clinics, eq(clinics.id, clinicMedia.clinicId))
    .where(
      and(
        eq(clinicMedia.clinicId, clinicId),
        eq(clinicMedia.status, "approved"),
        eq(clinics.status, "active"),
        eq(clinics.profileStatus, "published"),
      ),
    )
    .limit(20);
}
