"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { hashClinicInvitationToken } from "@/lib/clinic-invitation-rules";
import { clinicInvitationService } from "@/lib/clinic-invitations";
import { hashPasswordAsync } from "@/lib/password";
import { createSession, getSession, switchActiveClinic } from "@/lib/session";

export type InvitationActionResult = {
  ok: boolean;
  error?: string;
  message?: string;
  url?: string;
  invitationId?: number;
  clinicName?: string;
  role?: "doctor" | "receptionist";
};

async function invitationRateKey(value: string): Promise<boolean> {
  const key = hashClinicInvitationToken(value) ?? createHash("sha256").update(value.slice(0, 512)).digest("hex");
  return consumeAuthRateLimit("clinic-invitation", key);
}

export async function listClinicInvitations() {
  const session = await getSession();
  if (!session || session.clinicRole !== "owner") return [];
  try { return await clinicInvitationService.list(session.clinicId); } catch { return []; }
}

export async function createClinicInvitationAction(formData: FormData): Promise<InvitationActionResult> {
  const session = await getSession();
  if (!session || session.clinicRole !== "owner") return { ok: false, error: "فقط مالک این مطب می‌تواند اعضا را دعوت کند." };
  const email = formData.get("email");
  const role = formData.get("role");
  const emailText = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!await consumeAuthRateLimit("clinic-invitation", `${session.clinicId}:${session.userId}`) || !await consumeAuthRateLimit("clinic-invitation", `${session.clinicId}:${emailText}`)) {
    return { ok: false, error: "درخواست‌های زیادی ثبت شده است؛ کمی بعد دوباره تلاش کنید." };
  }
  const result = await clinicInvitationService.create({ clinicId: session.clinicId, inviterUserId: session.userId, email, role });
  if (!result.ok) return { ok: false, error: result.code === "already_member" ? "این حساب از قبل عضو مطب است." : result.code === "delivery_unavailable" ? "ارسال دعوت آماده نیست؛ دعوت ثبت نشد. تنظیمات ایمیل را بررسی کنید." : "دعوت ساخته نشد. اطلاعات را بررسی و دوباره تلاش کنید." };
  revalidatePath("/team");
  return result.delivery === "development_link"
    ? { ok: true, invitationId: result.invitationId, url: result.url, message: "ایمیل تنظیم نشده است. این لینک آزمایشی فقط برای کپی دستی در محیط توسعه ساخته شده؛ پیامی ارسال نشده است." }
    : { ok: true, invitationId: result.invitationId, message: "درخواست ارسال دعوت به سرویس ایمیل تحویل داده شد؛ تحویل به صندوق گیرنده از اینجا قابل تأیید نیست." };
}

export async function revokeClinicInvitationAction(invitationId: number): Promise<InvitationActionResult> {
  const session = await getSession();
  if (!session || session.clinicRole !== "owner") return { ok: false, error: "فقط مالک این مطب می‌تواند دعوت را لغو کند." };
  if (!Number.isSafeInteger(invitationId) || invitationId < 1) return { ok: false, error: "دعوت پیدا نشد." };
  const result = await clinicInvitationService.revoke({ clinicId: session.clinicId, invitationId, actorId: session.userId });
  if (!result.ok) return { ok: false, error: "دعوت فعال پیدا نشد." };
  revalidatePath("/team");
  return { ok: true, message: "دعوت لغو شد." };
}

export async function previewClinicInvitation(token: string): Promise<InvitationActionResult> {
  if (typeof token !== "string" || token.length > 64 || !await invitationRateKey(token)) return { ok: false, error: "این دعوت معتبر یا فعال نیست." };
  try {
    const result = await clinicInvitationService.preview(token);
    return result.ok ? { ok: true, clinicName: result.clinicName, role: result.role } : { ok: false, error: "این دعوت معتبر یا فعال نیست." };
  } catch { return { ok: false, error: "فعلاً امکان بررسی دعوت نیست." }; }
}

export async function acceptClinicInvitation(formData: FormData): Promise<InvitationActionResult> {
  const token = formData.get("token");
  if (typeof token !== "string" || token.length > 64 || !await invitationRateKey(token)) return { ok: false, error: "این دعوت معتبر یا فعال نیست." };
  const session = await getSession();
  if (!session) {
    const fullName = formData.get("fullName");
    const password = formData.get("password");
    if (typeof fullName !== "string" || fullName.trim().length < 2 || fullName.trim().length > 120 || typeof password !== "string" || password.length < 12 || password.length > 128) {
      return { ok: false, error: "نام و گذرواژهٔ ۱۲ تا ۱۲۸ نویسه‌ای را وارد کنید." };
    }
    const preview = await clinicInvitationService.preview(token);
    if (!preview.ok) return { ok: false, error: "این دعوت معتبر یا فعال نیست." };
    const accepted = await clinicInvitationService.accept({ token, fullName, passwordHash: await hashPasswordAsync(password) });
    if (!accepted.ok) return { ok: false, error: accepted.code === "login_required" ? "برای این ایمیل حساب وجود دارد؛ با همان ایمیل وارد شوید و لینک دعوت را دوباره باز کنید." : "پذیرش دعوت ممکن نشد. لینک ممکن است منقضی یا مصرف شده باشد." };
    await createSession({ userId: accepted.userId, clinicId: accepted.clinicId });
    redirect("/dashboard");
  }

  const accepted = await clinicInvitationService.accept({ token, existingUserId: session.userId });
  if (!accepted.ok) return { ok: false, error: accepted.code === "recipient_mismatch" ? "این دعوت برای حساب واردشده صادر نشده است." : accepted.code === "role_mismatch" ? "نقش حساب با نقش دعوت‌شده هم‌خوان نیست؛ از مالک مطب دعوتی با نقش درست بخواهید." : "پذیرش دعوت ممکن نشد. لینک ممکن است منقضی یا مصرف شده باشد." };
  if (!await switchActiveClinic(accepted.clinicId)) return { ok: false, error: "دعوت پذیرفته شد؛ برای ورود به مطب دوباره وارد شوید." };
  redirect("/dashboard");
}
