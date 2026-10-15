import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {pendingGoogle} from "@/lib/auth/google";
import {googleCookieName,googleEnabled} from "@/lib/auth/google-protocol";
import {getTrustedRequestOrigin,getRequestSurface} from "@/lib/host-policy";
export const runtime='nodejs';
export async function GET(request:Request){
 const origin=getTrustedRequestOrigin(request),surface=getRequestSurface(request.headers.get('host')??new URL(request.url).host);
 if(!origin||!surface||surface==='manager')return NextResponse.json({enabled:false},{status:403,headers:{'Cache-Control':'no-store'}});
 try{const pending=await pendingGoogle((await cookies()).get(googleCookieName('pending'))?.value??'',origin);return NextResponse.json({enabled:googleEnabled(),pending:pending?{role:pending.role,email:pending.email,displayName:pending.displayName}:null},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({enabled:false,pending:null},{headers:{'Cache-Control':'no-store'}});}
}
