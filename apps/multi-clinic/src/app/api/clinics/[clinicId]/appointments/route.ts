import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { AppointmentInputError, AppointmentTransitionError, listStaffDayAppointments, staffAppointmentRoles, transitionStaffAppointment } from "@/lib/appointments/staff";
import { genericFailure, isSameOriginMutation, readJsonObject } from "@/lib/http";
import { tehranDate } from "@/lib/appointments/booking";
export const runtime = "nodejs";
type Context = { params: Promise<{ clinicId: string }> };
function failure(error: unknown) { return genericFailure(error instanceof AuthorizationError ? 403 : error instanceof AppointmentInputError ? 400 : error instanceof AppointmentTransitionError ? 409 : 503); }
export async function GET(request: Request, context: Context) {
  try {
    const { clinicId } = await context.params, scope = await requireClinicMembership(clinicId, staffAppointmentRoles), params = new URL(request.url).searchParams;
    const result = await listStaffDayAppointments(scope, params.get("date") ?? tehranDate(new Date()), params.get("branchId") ?? undefined);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 2048); if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params, scope = await requireClinicMembership(clinicId, staffAppointmentRoles);
    const appointment = await transitionStaffAppointment(scope, { appointmentId: String(body.appointmentId ?? ""), status: String(body.status ?? ""), expectedStatus: String(body.expectedStatus ?? ""), reason: body.reason });
    return Response.json({ ok: true, appointment }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
