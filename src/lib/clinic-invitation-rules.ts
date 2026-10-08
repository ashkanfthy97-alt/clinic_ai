import { createHash, randomBytes } from "node:crypto";

export type ClinicInvitationState = {
  emailNormalized: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
};

export function normalizeInvitationEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function createClinicInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: createHash("sha256").update(token).digest("hex") };
}

export function hashClinicInvitationToken(value: unknown): string | null {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  return createHash("sha256").update(value).digest("hex");
}

export function canAcceptClinicInvitation(
  invitation: ClinicInvitationState,
  clinicStatus: string,
  recipientEmail: string,
  now = new Date(),
): boolean {
  return clinicStatus === "active" &&
    invitation.acceptedAt === null && invitation.revokedAt === null &&
    invitation.expiresAt instanceof Date && Number.isFinite(invitation.expiresAt.getTime()) && invitation.expiresAt > now &&
    normalizeInvitationEmail(recipientEmail) === invitation.emailNormalized;
}
