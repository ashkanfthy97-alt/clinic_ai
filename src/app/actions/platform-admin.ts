"use server";

import { revalidatePath } from "next/cache";
import { getPlatformAdminSession, createPlatformSupportGrant, revokePlatformSupportGrant, updateManagedClinicStatus } from "@/lib/platform-admin";

export type PlatformActionResult = { ok: boolean; error?: string; message?: string; url?: string };

export async function setManagedClinicStatus(clinicId: number, status: "active" | "suspended"): Promise<PlatformActionResult> {
  const session = await getPlatformAdminSession();
  if (!session) return { ok: false, error: "برای این عملیات مجوز مدیریت پلتفرم لازم است." };
  if (status !== "active" && status !== "suspended") return { ok: false, error: "وضعیت انتخاب‌شده معتبر نیست." };
  const result = await updateManagedClinicStatus(session, clinicId, status);
  if (!result.ok) return { ok: false, error: result.code === "tenant_security_not_ready" ? "تا عبور جداسازی داده از گیت امنیتی، فعال‌سازی کلینیک ممکن نیست." : result.code === "phone_not_verified" ? "برای فعال‌سازی باید شمارهٔ کلینیک تأیید شده باشد." : "تغییر وضعیت انجام نشد." };
  revalidatePath("/platform");
  return { ok: true, message: status === "active" ? "کلینیک فعال شد." : "کلینیک تعلیق و نشست‌هایش باطل شدند." };
}

export async function createPlatformSupportAccess(formData: FormData): Promise<PlatformActionResult> {
  const session = await getPlatformAdminSession();
  if (!session) return { ok: false, error: "برای این عملیات مجوز مدیریت پلتفرم لازم است." };
  const clinicId = Number(formData.get("clinicId"));
  const purpose = formData.get("purpose");
  if (typeof purpose !== "string") return { ok: false, error: "دلیل پشتیبانی باید دست‌کم ۱۲ نویسه باشد." };
  const grant = await createPlatformSupportGrant(session, clinicId, purpose);
  if (!grant.ok) return { ok: false, error: grant.code === "invalid_input" ? "شناسهٔ کلینیک یا دلیل پشتیبانی معتبر نیست." : "دسترسی پشتیبانی ساخته نشد." };
  revalidatePath("/platform");
  return { ok: true, url: `/platform/access/${clinicId}?grant=${grant.grantId}`, message: "دسترسی فقط‌خواندنی و محدود به اطلاعات مدیریتی ساخته شد؛ پرونده‌های بیماران در آن نمایش داده نمی‌شوند." };
}

export async function revokePlatformSupportAccess(grantId: number): Promise<PlatformActionResult> {
  const session = await getPlatformAdminSession();
  if (!session) return { ok: false, error: "برای این عملیات مجوز مدیریت پلتفرم لازم است." };
  const result = await revokePlatformSupportGrant(session, grantId);
  if (!result.ok) return { ok: false, error: "مجوز فعال پیدا نشد." };
  revalidatePath("/platform");
  return { ok: true, message: "دسترسی پشتیبانی لغو شد." };
}
