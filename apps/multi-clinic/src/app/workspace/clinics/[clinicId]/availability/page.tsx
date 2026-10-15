import { requireClinicMembership } from "@/lib/auth/authorization";
import { doctorScheduleCatalog, getDoctorSchedule } from "@/lib/dental/availability";
import { DoctorAvailabilityEditor } from "@/components/dental/availability-editor";
export const dynamic = "force-dynamic";
export default async function DoctorAvailability({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ target?: string }> }) {
  const { clinicId } = await params, query = await searchParams, scope = await requireClinicMembership(clinicId, ["doctor"]), targets = await doctorScheduleCatalog(scope), target = targets.find((row) => `${row.branchId}:${row.practitionerId}` === query.target) ?? targets[0];
  return <section className="wrap page-section"><h1>برنامهٔ حضور پزشک</h1><p>ساعات به وقت تهران هستند. غیبت با نوبت فعال تداخل نخواهد داشت.</p>{target ? <><form><label>شعبه و پزشک<select name="target" defaultValue={`${target.branchId}:${target.practitionerId}`}>{targets.map((row) => <option key={`${row.branchId}:${row.practitionerId}`} value={`${row.branchId}:${row.practitionerId}`}>{row.branchName} · {row.displayName}</option>)}</select></label><button className="button secondary">انتخاب برنامه</button></form><DoctorAvailabilityEditor key={`${target.branchId}:${target.practitionerId}`} clinicId={clinicId} branchId={target.branchId} practitionerId={target.practitionerId} initial={await getDoctorSchedule(scope, target.branchId, target.practitionerId)} /></> : <p>ابتدا پزشک فعال را به شعبه متصل کنید.</p>}</section>;
}
