export type PublicSlot = { start: string; end: string };

export type PublicSlotsResult =
  | { ok: true; slots: PublicSlot[] }
  | { ok: false };

export type PublicSlotsStatus = "loading" | "unavailable" | "empty" | "available";

export function publicSlotsStatus(result: PublicSlotsResult): PublicSlotsStatus {
  if (!result.ok) return "unavailable";
  return result.slots.length > 0 ? "available" : "empty";
}

export function makeBookingRequestId(
  initialized: boolean,
  createId: () => string,
): string | null {
  if (!initialized) return null;

  try {
    const requestId = createId();
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)
      ? requestId
      : null;
  } catch {
    return null;
  }
}
