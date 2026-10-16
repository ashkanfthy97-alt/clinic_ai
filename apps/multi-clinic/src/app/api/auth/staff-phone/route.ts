import {verifyStaffPhone} from '@/lib/auth/staff-phone';
import {genericFailure,isSameOriginMutation,readJsonObject} from '@/lib/http';
import {canAttemptRateLimitedRequest} from '@/lib/auth/rate-limit';
export async function POST(request:Request){
 if(!isSameOriginMutation(request))return genericFailure(403);
 if(!await canAttemptRateLimitedRequest(request,{scope:'staff_phone_ip',maximum:25}))return genericFailure(429);
 const body=await readJsonObject(request);if(!body)return genericFailure();
 try{return Response.json(await verifyStaffPhone(body),{headers:{'Cache-Control':'no-store'}});}catch{return genericFailure(400);}
}
