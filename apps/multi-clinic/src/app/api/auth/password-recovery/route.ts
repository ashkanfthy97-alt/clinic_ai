import { requestPasswordRecovery } from "@/lib/auth/password-recovery";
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
  const body = await readJsonObject(request, 1024),
    email = normalizeEmail(body?.email);
  try {
    if (email) await requestPasswordRecovery(email);
  } catch {
    /* No account-dependent status or delivery details. */
  }
  return Response.json(response, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  });
}
