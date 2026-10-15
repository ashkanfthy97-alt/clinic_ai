import { and, asc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { appointmentRequests, clinicBranches } from "@/db/schema";
import { AuthorizationError, requireClinicMembership } from "@/lib/auth/authorization";
import { decryptPatientPhone } from "@/lib/patients/phone";
import { genericFailure, isSameOriginMutation, isUuid, readJsonObject } from "@/lib/http";
import { generateBookableSlots, wallTimeToUtc } from "@/lib/availability/generate";
export const runtime = "nodejs";
type Context = { params: Promise<{ clinicId: string }> };
const roles = ["owner", "manager", "doctor", "receptionist"] as const;
export async function GET(_request: Request, context: Context) {
  try {
    const { clinicId } = await context.params; const scope = await requireClinicMembership(clinicId, roles);
    const rows = await db.select().from(appointmentRequests).where(and(eq(appointmentRequests.clinicId, scope.clinicId), inArray(appointmentRequests.status, ["new", "contacted", "slot_proposed"]))).orderBy(asc(appointmentRequests.createdAt)).limit(100);
    return NextResponse.json({ requests: rows.map((r) => ({ id: r.id, phone: decryptPatientPhone(r.phoneCiphertext), preferredTimes: r.preferredTimes, contactMethod: r.contactMethod, status: r.status, serviceId: r.serviceId, proposedPractitionerId: r.proposedPractitionerId, proposedStartsAt: r.proposedStartsAt, createdAt: r.createdAt })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
export async function POST(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048); if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params; const scope = await requireClinicMembership(clinicId, roles);
    if (!isUuid(String(body.requestId ?? ""))) return genericFailure();
    const requestId = String(body.requestId), action = body.action;
    const [current] = await db.select().from(appointmentRequests).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.clinicId, scope.clinicId))).limit(1);
    if (!current || ["closed", "converted"].includes(current.status)) return genericFailure(409);
    if (action === "contacted") {
      await db.update(appointmentRequests).set({ status: "contacted" }).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.clinicId, scope.clinicId), inArray(appointmentRequests.status, ["new", "contacted", "slot_proposed"])));
    } else if (action === "propose") {
      const local = String(body.startsAt ?? ""), serviceId = String(body.serviceId ?? current.serviceId ?? ""), practitionerId = String(body.practitionerId ?? "");
      if (!isUuid(serviceId) || !isUuid(practitionerId) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return genericFailure();
      const [branch] = await db.select({ timeZone: clinicBranches.timeZone }).from(clinicBranches).where(and(eq(clinicBranches.id, current.branchId), eq(clinicBranches.clinicId, scope.clinicId))).limit(1);
      const [, time] = local.split("T"), [hour, minute] = time.split(":").map(Number);
      const proposed = branch ? wallTimeToUtc(local.slice(0, 10), hour * 60 + minute, branch.timeZone) : null;
      if (!proposed || proposed <= new Date()) return genericFailure();
      const slots = await generateBookableSlots({ branchId: current.branchId, practitionerId, serviceId, from: proposed, through: new Date(proposed.getTime() + 8 * 60 * 60_000) });
      if (!slots.some((slot) => slot.start.getTime() === proposed.getTime())) return genericFailure(409);
      await db.update(appointmentRequests).set({ status: "slot_proposed", serviceId, proposedPractitionerId: practitionerId, proposedStartsAt: proposed }).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.clinicId, scope.clinicId), inArray(appointmentRequests.status, ["new", "contacted", "slot_proposed"])));
    } else if (action === "close") {
      await db.update(appointmentRequests).set({ status: "closed" }).where(and(eq(appointmentRequests.id, requestId), eq(appointmentRequests.clinicId, scope.clinicId), inArray(appointmentRequests.status, ["new", "contacted", "slot_proposed"])));
    } else return genericFailure();
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}
