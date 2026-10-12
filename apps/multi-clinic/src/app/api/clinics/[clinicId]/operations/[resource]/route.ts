import { NextResponse } from "next/server";
import {
  AuthorizationError,
  requireClinicMembership,
} from "@/lib/auth/authorization";
import {
  operationRoles,
  getBranch,
  listClinicOperations,
  saveBranch,
  savePractitioner,
  saveService,
  saveWeeklySchedule,
  saveScheduleException,
  revokeClinicMembership,
  revokeStaffInvitation,
  OperationInputError,
} from "@/lib/clinics/operations";
import {
  generateBookableSlots,
  wallTimeToUtc,
} from "@/lib/availability/generate";
import {
  genericFailure,
  isSameOriginMutation,
  readJsonObject,
} from "@/lib/http";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
export const runtime = "nodejs";
type Context = { params: Promise<{ clinicId: string; resource: string }> };
export async function GET(request: Request, context: Context) {
  try {
    const { clinicId, resource } = await context.params;
    const scope = await requireClinicMembership(clinicId, operationRoles);
    if (resource !== "overview") return genericFailure(404);
    return NextResponse.json(await listClinicOperations(scope), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return genericFailure(error instanceof AuthorizationError ? 403 : 503);
  }
}
export async function POST(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 16384);
  if (!body) return genericFailure();
  try {
    const { clinicId, resource } = await context.params;
    const scope = await requireClinicMembership(clinicId, operationRoles);
    if (
      !(await consumeAuthRateLimit({
        scope: "clinic_operations",
        identifier: `${clinicId}:${scope.userId}`,
        maximum: 100,
        windowMs: 900000,
      }))
    )
      return genericFailure(429);
    let result;
    switch (resource) {
      case "branches":
        result = await saveBranch(scope, body);
        break;
      case "practitioners":
        result = await savePractitioner(scope, body);
        break;
      case "services":
        result = await saveService(scope, body);
        break;
      case "schedules":
        result = await saveWeeklySchedule(scope, body);
        break;
      case "exceptions":
        result = await saveScheduleException(scope, body);
        break;
      case "memberships":
        result = await revokeClinicMembership(scope, String(body.userId));
        break;
      case "invitations":
        result = await revokeStaffInvitation(scope, String(body.inviteId));
        break;
      case "availability": {
        let from = new Date(String(body.from)),
          through = new Date(String(body.through));
        if (body.localDate !== undefined) {
          const branch = await getBranch(scope, String(body.branchId));
          if (typeof body.localDate !== "string")
            throw new OperationInputError();
          const first = wallTimeToUtc(body.localDate, 0, branch.timeZone);
          if (!first) throw new OperationInputError();
          const endDate = new Date(
            Date.parse(`${body.localDate}T00:00Z`) + 2 * 86400000,
          )
            .toISOString()
            .slice(0, 10);
          const last = wallTimeToUtc(endDate, 0, branch.timeZone);
          if (!last) throw new OperationInputError();
          from = first;
          through = last;
        }
        result = await generateBookableSlots({
          branchId: String(body.branchId),
          practitionerId: String(body.practitionerId),
          serviceId: String(body.serviceId),
          from,
          through,
          scope,
        });
        break;
      }
      default:
        return genericFailure(404);
    }
    return NextResponse.json(
      { ok: true, result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return genericFailure(
      error instanceof AuthorizationError
        ? 403
        : error instanceof OperationInputError
          ? 400
          : 503,
    );
  }
}
