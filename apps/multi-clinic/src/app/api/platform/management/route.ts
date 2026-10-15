import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { saveBuilding,updateClinicStatus,updateUserStatus,linkBranchBuilding } from "@/lib/platform/management";
import { genericFailure,isSameOriginMutation,readJsonObject } from "@/lib/http";
export async function POST(request:Request) {
 if(!isSameOriginMutation(request))return genericFailure(403);
 try {
 const actor=await requirePlatformAdmin(),body=await readJsonObject(request,4096);if(!body)return genericFailure();
 if(body.action==='building')await saveBuilding(actor,body);
 else if(body.action==='clinic_status'&&['active','suspended'].includes(String(body.status)))await updateClinicStatus(actor,String(body.id),body.status as 'active'|'suspended');
 else if(body.action==='user_status'&&[true,false,'true','false'].includes(body.disabled as boolean|string))await updateUserStatus(actor,String(body.id),body.disabled===true||body.disabled==='true');
 else if(body.action==='link_building')await linkBranchBuilding(actor,String(body.branchId),String(body.buildingId));
 else return genericFailure();
 return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return genericFailure(403);}
}
