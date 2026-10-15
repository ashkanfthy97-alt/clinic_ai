import {redirect} from 'next/navigation';
import {requireClinicMembership} from '@/lib/auth/authorization';
import {getPageUser} from '@/lib/auth/page-user';
import {getClinicForMember} from '@/lib/tenancy/queries';
import {clinicDentalDashboard,listClinicPatients} from '@/lib/dental/patients';
import {clinicDayRange} from '@/lib/dental/time';
import {ReferenceClinicDashboard} from '@/components/reference-clinic-dashboard';
export const dynamic='force-dynamic';
export default async function ClinicHome({params}:{params:Promise<{clinicId:string}>}){if(!await getPageUser())redirect('/login');const {clinicId}=await params;let scope;try{scope=await requireClinicMembership(clinicId,['doctor','receptionist','owner','manager'])}catch{redirect('/access-denied')}if(scope.role!=='doctor'&&scope.role!=='receptionist')redirect(`/workspace/clinics/${clinicId}/settings`);const clinic=await getClinicForMember(scope);if(!clinic)redirect('/access-denied');const range=clinicDayRange();const [visits,patients]=await Promise.all([clinicDentalDashboard(scope,{from:range.start,through:range.end}),listClinicPatients(scope)]);return <ReferenceClinicDashboard clinicId={clinicId} clinicName={clinic.name} specialty={clinic.treatmentCategory} role={scope.role} visits={visits} patients={patients.map(p=>({patientId:p.patientId,code:p.code,profile:p.profile}))}/>}
