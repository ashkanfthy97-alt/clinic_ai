import { completePasswordRecovery } from "@/lib/auth/password-recovery";
import {
  boundedText,
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048),
    token = boundedText(body?.token, 128),
    password = boundedText(body?.password, 128);
  try {
    if (
      !token ||
      !password ||
      !(await completePasswordRecovery(token, password, request))
    )
      return genericFailure();
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return genericFailure();
  }
}
