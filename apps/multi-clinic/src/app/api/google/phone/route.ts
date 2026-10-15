import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {requestGooglePhone} from "@/lib/auth/google";
import {googleCookieName} from "@/lib/auth/google-protocol";
import {getTrustedRequestOrigin} from "@/lib/host-policy";
import {isSameOriginMutation,readJsonObject,genericFailure} from "@/lib/http";
export const runtime='nodejs';
export async function POST(request:Request){
 if(!isSameOriginMutation(request))return genericFailure(403);const origin=getTrustedRequestOrigin(request),body=await readJsonObject(request,1024);if(!origin||!body)return genericFailure();
 try{const result=await requestGooglePhone((await cookies()).get(googleCookieName('pending'))?.value??'',origin,body.mobile);return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});}catch{return genericFailure(400);}
}
