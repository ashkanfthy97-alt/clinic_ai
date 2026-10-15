import {listPublicClinics} from '@/lib/tenancy/public';
import {listPublicMedia} from '@/lib/platform/profiles';
import ReferenceHome from '@/components/reference-home';
export const dynamic='force-dynamic';
export default async function HomePage(){
 const clinics=await listPublicClinics();
 const demoPreview=process.env.NODE_ENV!=='production'&&process.env.LOCAL_DEMO_MODE==='true';
 const featured=await Promise.all(clinics.slice(0,4).map(async clinic=>{
  const first=(await listPublicMedia(clinic.id))[0];
  return {...clinic,image:first?{src:`/api/clinics/${clinic.id}/media/${first.id}`,alt:first.decorative?'':first.alt}:null};
 }));
 return <ReferenceHome clinics={featured} demoPreview={demoPreview}/>;
}
