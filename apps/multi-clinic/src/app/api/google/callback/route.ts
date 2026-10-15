import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {consumeGoogleAttempt,createGooglePending} from "@/lib/auth/google";
import {exchangeGoogleCode,googleCookieName} from "@/lib/auth/google-protocol";
import {getRequestSurface,getTrustedRequestOrigin} from "@/lib/host-policy";
export const runtime='nodejs';
export async function GET(request:Request){
 const origin=getTrustedRequestOrigin(request),surface=getRequestSurface(request.headers.get('host')??new URL(request.url).host);
 if(!origin||!surface||surface==='manager')return new NextResponse(null,{status:403});
 const response=NextResponse.redirect(new URL('/verify-google?error=google',origin),303);response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');response.cookies.set(googleCookieName('flow'),'',{path:'/',maxAge:0,httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax'});
 try{
 const params=new URL(request.url).searchParams,code=params.get('code')??'',state=params.get('state')??'',browser=(await cookies()).get(googleCookieName('flow'))?.value??'';
 const attempt=await consumeGoogleAttempt(origin,state,browser);if(params.has('error')||!code||code.length>4096)throw new Error('Google unavailable');
 const identity=await exchangeGoogleCode(origin,code,attempt.verifier,attempt.nonce),token=await createGooglePending(attempt,identity);
 response.headers.set('Location',new URL('/verify-google',origin).href);response.cookies.set(googleCookieName('pending'),token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:900});return response;
 }catch{return response;}
}
