import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { clinicBranches, clinics } from "@/db/schema";
import { generateBookableSlots, wallTimeToUtc } from "@/lib/availability/generate";
import { canAttemptRateLimitedRequest } from "@/lib/auth/rate-limit";
import { genericFailure, isUuid } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    if (!(await canAttemptRateLimitedRequest(request, { scope: "public_slots", maximum: 60 }))) return genericFailure(429);
    const url = new URL(request.url), branchId = url.searchParams.get("branchId") ?? "", practitionerId = url.searchParams.get("practitionerId") ?? "", serviceId = url.searchParams.get("serviceId") ?? "", date = url.searchParams.get("date") ?? "";
    if (![branchId, practitionerId, serviceId].every(isUuid) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return genericFailure();
    const [branch] = await db.select({ zone: clinicBranches.timeZone }).from(clinicBranches).innerJoin(clinics, eq(clinics.id, clinicBranches.clinicId)).where(and(eq(clinicBranches.id, branchId), eq(clinicBranches.active, true), eq(clinicBranches.isPublished, true), eq(clinics.status, "active"), eq(clinics.profileStatus, "published"))).limit(1);
    if (!branch) return NextResponse.json({ slots: [] }, { headers: { "Cache-Control": "no-store" } });
    const from = wallTimeToUtc(date, 0, branch.zone);
    const nextDate = new Date(Date.parse(`${date}T00:00:00Z`) + 2 * 86400000).toISOString().slice(0, 10);
    const through = wallTimeToUtc(nextDate, 0, branch.zone);
    if (!from || !through) return genericFailure();
    const slots = await generateBookableSlots({ branchId, practitionerId, serviceId, from, through });
    return NextResponse.json({ slots: slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString() })) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(503); }
}
