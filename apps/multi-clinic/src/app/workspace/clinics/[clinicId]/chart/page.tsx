import {redirect} from 'next/navigation';
import {requireClinicMembership} from '@/lib/auth/authorization';
import {getClinicForMember} from '@/lib/tenancy/queries';
import ClinicalWorkspacePage from '../clinical/page';
export const dynamic='force-dynamic';
export default async function DentalChartPage({params}:{params:Promise<{clinicId:string}>}){const {clinicId}=await params;const scope=await requireClinicMembership(clinicId,['doctor']);const clinic=await getClinicForMember(scope);if(clinic?.treatmentCategory!=='دندان‌پزشکی')redirect('/access-denied');return <ClinicalWorkspacePage params={params}/>}
