import { requestPasswordRecovery } from "@/lib/auth/password-recovery";
import {emailProvider} from "@/lib/notifications/email-provider";
import {
  genericFailure,
  isSameOriginMutation,
  normalizeEmail,
  readJsonObject,
} from "@/lib/http";
const response = {
  ok: true,
  message: "اگر حساب واجد شرایط باشد، راهنمای بازیابی ارسال می‌شود.",
};
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  if(!emailProvider.configured) return Response.json({ok:false,errorCode:'RECOVERY_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
  const body = await readJsonObject(request, 1024),
    email = normalizeEmail(body?.email);
  try {
    if (email) await requestPasswordRecovery(email, emailProvider, request);
  } catch {
    /* No account-dependent status or delivery details. */
  }
  return Response.json(response, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  });
}
