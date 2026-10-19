import 'server-only';
import { listPublicClinics, getPublicBookingCatalog } from '@/lib/tenancy/public';
import type { PublicAppointmentOption } from './match';

export async function getPublicAppointmentOptions(): Promise<PublicAppointmentOption[]> {
  const clinics = await listPublicClinics();
  const groups = await Promise.all(clinics.map(async clinic => {
    const catalog = await getPublicBookingCatalog(clinic.id);
    return catalog.combinations.map(item => ({ clinicName: clinic.name, slug: clinic.slug, branchName: catalog.branches.find(branch => branch.id === item.branchId)?.name ?? '', branchId: item.branchId, practitionerName: item.practitionerName, practitionerId: item.practitionerId, serviceName: item.serviceName, serviceId: item.serviceId }));
  }));
  return groups.flat();
}
