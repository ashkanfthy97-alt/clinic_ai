import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {finishGoogle} from "@/lib/auth/google";
import {googleCookieName} from "@/lib/auth/google-protocol";
import {sessionCookieName} from "@/lib/auth/session";
import {patientSessionCookieName} from "@/lib/patients/session";
import {getTrustedRequestOrigin} from "@/lib/host-policy";
import {isSameOriginMutation,readJsonObject,genericFailure} from "@/lib/http";
export const runtime='nodejs';
export async function POST(request:Request){
 if(!isSameOriginMutation(request))return genericFailure(403);const origin=getTrustedRequestOrigin(request),body=await readJsonObject(request,2048);if(!origin||!body)return genericFailure();
 try{const result=await finishGoogle((await cookies()).get(googleCookieName('pending'))?.value??'',origin,body);const response=NextResponse.json({ok:true,redirect:result.redirect},{headers:{'Cache-Control':'no-store'}});response.cookies.set(result.kind==='patient'?patientSessionCookieName():sessionCookieName(),result.token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',expires:result.expiresAt});response.cookies.set(googleCookieName('pending'),'',{path:'/',maxAge:0,httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax'});return response;}catch(error){const code=error instanceof Error&&['GOOGLE_ADMIN_PASSWORD_REQUIRED','GOOGLE_LINK_REQUIRED','GOOGLE_MFA_INVALID','GOOGLE_ADMIN_UNAVAILABLE'].includes(error.message)?error.message:error instanceof Error&&error.message==='Identity expired'?'GOOGLE_FLOW_EXPIRED':'GOOGLE_LOGIN_FAILED';return NextResponse.json({ok:false,errorCode:code},{status:400,headers:{'Cache-Control':'no-store'}});}
}
