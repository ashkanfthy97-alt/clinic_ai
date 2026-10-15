import {redirect} from 'next/navigation';
import {getPageUser} from '@/lib/auth/page-user';
import {platformOverview} from '@/lib/platform/management';
import {ReferenceManagerDashboard} from '@/components/reference-manager-dashboard';
export const dynamic='force-dynamic';
export default async function PlatformDashboard(){const user=await getPageUser();if(!user)redirect('/login');if(user.platformRole!=='platform_admin')redirect('/access-denied');if(!user.mfaVerified)redirect('/workspace/platform/security');const data=await platformOverview();return <ReferenceManagerDashboard clinics={data.clinics.map(row=>({id:String(row.id),name:String(row.name),slug:String(row.slug),specialty:String(row.treatment_category),status:String(row.status),profileStatus:String(row.profile_status)}))} buildings={data.buildings.map(row=>({id:String(row.id),name:String(row.name),city:String(row.city),clinicCount:Number(row.clinic_count),active:Boolean(row.active)}))} reports={{clinics:Number(data.reports.clinics),users:Number(data.reports.users),pending:Number(data.reports.pending),buildings:data.buildings.length}}/>}
