import { listPublicClinics, getPublicBookingCatalog } from '@/lib/tenancy/public';
import PublicAppointmentAssistant from '@/components/public-appointment-assistant';
export const dynamic = 'force-dynamic';
export default async function AppointmentAssistantPage() {
  const clinics = await listPublicClinics();
  const groups = await Promise.all(clinics.map(async clinic => {
    const catalog = await getPublicBookingCatalog(clinic.id);
    return catalog.combinations.map(item => ({ clinicName: clinic.name, slug: clinic.slug, branchName: catalog.branches.find(branch => branch.id === item.branchId)?.name ?? '', branchId: item.branchId, practitionerName: item.practitionerName, practitionerId: item.practitionerId, serviceName: item.serviceName, serviceId: item.serviceId }));
  }));
  return <PublicAppointmentAssistant options={groups.flat()}/>;
}
