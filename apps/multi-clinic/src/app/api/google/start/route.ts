import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth/session";
import {startGoogle,googleRoleAllowed} from "@/lib/auth/google";
import {isGoogleRole,googleCookieName} from "@/lib/auth/google-protocol";
import {getRequestSurface,getTrustedRequestOrigin} from "@/lib/host-policy";
import {isSameOriginMutation,readJsonObject,genericFailure} from "@/lib/http";
import {consumeAuthRateLimit,canAttemptRateLimitedRequest} from "@/lib/auth/rate-limit";
export const runtime='nodejs';
export async function POST(request:Request){
 if(!isSameOriginMutation(request))return genericFailure(403);
 const surface=getRequestSurface(request.headers.get('host')??new URL(request.url).host),origin=getTrustedRequestOrigin(request),body=await readJsonObject(request,1024);
 if(!origin||!surface||!isGoogleRole(body?.role)||!googleRoleAllowed(origin,body.role))return genericFailure(403);
 try{
 if(!await consumeAuthRateLimit({scope:'google_start_global',identifier:'google_start',maximum:100,windowMs:900000})||!await canAttemptRateLimitedRequest(request,{scope:'google_start_ip',maximum:20}))return genericFailure(429);
 const result=await startGoogle(origin,body.role,body.intent==='login'?null:await getCurrentUser());const response=NextResponse.json({url:result.url},{headers:{'Cache-Control':'no-store'}});response.cookies.set(googleCookieName('flow'),result.browser,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:600});response.cookies.set(googleCookieName('pending'),'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});return response;
 }catch{return genericFailure(503);}
}
