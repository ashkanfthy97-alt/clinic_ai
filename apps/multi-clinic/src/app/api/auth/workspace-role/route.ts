import { requireClinicMembership } from "@/lib/auth/authorization";
import { genericFailure } from "@/lib/http";
import { getCurrentUser } from "@/lib/auth/session";
import { getClinicForMember } from "@/lib/tenancy/queries";
export async function GET(request: Request) {
  try {
    const clinicId = new URL(request.url).searchParams.get("clinicId") ?? "";
    const user = await getCurrentUser();
    if (!user) return genericFailure(403);
    if (!clinicId) return Response.json({ displayName: user.displayName }, { headers: { "Cache-Control": "no-store" } });
    const scope = await requireClinicMembership(clinicId, ["doctor", "receptionist", "owner", "manager"]);
    const clinic = await getClinicForMember(scope);
    return Response.json({ clinicId: scope.clinicId, role: scope.role, displayName: user.displayName, clinicName: clinic?.name, specialty: clinic?.treatmentCategory }, { headers: { "Cache-Control": "no-store" } });
  } catch { return genericFailure(403); }
}
