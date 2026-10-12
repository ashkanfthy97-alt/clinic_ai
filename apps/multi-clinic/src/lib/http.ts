import "server-only";

// Browser mutations must carry the exact configured origin and JSON content type.
// Do not derive a trusted production origin from forwarded/client headers.
export function isSameOriginMutation(request: Request): boolean {
  try {
    const configured = process.env.APP_ORIGIN;
    if (process.env.NODE_ENV === "production" && !configured) return false;
    const expected = new URL(configured ?? request.url).origin;
    return request.headers.get("origin") === expected &&
      request.headers.get("content-type")?.split(";")[0].trim() === "application/json" &&
      request.headers.get("sec-fetch-site") !== "cross-site";
  } catch {
    return false;
  }
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function readJsonObject(request: Request, maxBytes = 8192): Promise<Record<string, unknown> | null> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) return null;
  try {
    const reader = request.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const raw = Buffer.concat(chunks, size).toString("utf8");
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function boundedText(value: unknown, max: number, min = 1): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length >= min && text.length <= max ? text : null;
}

export function genericFailure(status = 400): Response {
  return Response.json({ error: "درخواست انجام نشد." }, { status, headers: { "Cache-Control": "no-store" } });
}
