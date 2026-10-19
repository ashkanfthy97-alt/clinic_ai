import "server-only";
import { createHash, createHmac, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { normalizeEmail } from "@/lib/http";
import type {GoogleCallbackStage} from './google-callback-diagnostics';
export type GoogleRole = "doctor" | "receptionist" | "patient" | "platform_admin";
export function isGoogleRole(value: unknown): value is GoogleRole { return ["doctor","receptionist","patient","platform_admin"].includes(String(value)); }
export const opaque = () => randomBytes(32).toString("base64url");
function secret() { const value=process.env.SESSION_SECRET; if(!value||value.length<32) throw new Error("Identity unavailable"); return value; }
export function googleHash(value: string) { return createHmac("sha256",secret()).update("google-identity:"+value).digest("hex"); }
export function sealVerifier(value:string) { const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",createHash("sha256").update("google-pkce:"+secret()).digest(),iv);return [iv.toString("base64url"),Buffer.concat([cipher.update(value,"utf8"),cipher.final()]).toString("base64url"),cipher.getAuthTag().toString("base64url")].join("."); }
export function openVerifier(value:string) { const [iv,data,tag]=value.split(".");const cipher=createDecipheriv("aes-256-gcm",createHash("sha256").update("google-pkce:"+secret()).digest(),Buffer.from(iv,"base64url"));cipher.setAuthTag(Buffer.from(tag,"base64url"));return Buffer.concat([cipher.update(Buffer.from(data,"base64url")),cipher.final()]).toString("utf8"); }
export function googleConfig(origin: string) {
 const clientId=process.env.GOOGLE_CLIENT_ID,clientSecret=process.env.GOOGLE_CLIENT_SECRET;
 if(!clientId||!clientSecret||clientId.length>255||clientSecret.length>1024) throw new Error("Google unavailable");
 const url=new URL(origin);if(process.env.NODE_ENV==='production'&&url.protocol!=='https:')throw new Error("Google unavailable");
 return {clientId,clientSecret,redirectUri:new URL('/api/google/callback',url).href};
}
export function googleEnabled() { return Boolean(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET); }
export function authorizationUrl(origin:string,state:string,nonce:string,verifier:string) {
 const config=googleConfig(origin);const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 url.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:'openid email profile',state,nonce,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'}).toString();return url.href;
}
const googleKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:8000});
export async function verifyGoogleIdToken(token:string,nonce:string,clientId:string,key:Parameters<typeof jwtVerify>[1]=googleKeys) {
 if(token.length>20000)throw new Error('Invalid identity');
 const {payload}=await jwtVerify(token,key,{issuer:['https://accounts.google.com','accounts.google.com'],audience:clientId,algorithms:['RS256'],requiredClaims:['exp','iat','sub','nonce','email','email_verified'],maxTokenAge:'10m',clockTolerance:5});
 const email=normalizeEmail(payload.email);
 if(payload.nonce!==nonce||payload.email_verified!==true||!email||!payload.sub||payload.sub.length>255||(payload.azp!==undefined&&payload.azp!==clientId)||(Array.isArray(payload.aud)&&payload.aud.length>1&&payload.azp!==clientId))throw new Error('Invalid identity');
 return {subject:payload.sub,email,displayName:typeof payload.name==='string'?payload.name.slice(0,160).trim()||'کاربر گوگل':'کاربر گوگل'};
}
export async function exchangeGoogleCode(origin:string,code:string,verifier:string,nonce:string,onStage?:(stage:GoogleCallbackStage)=>void) {
 onStage?.('token_exchange');
 const config=googleConfig(origin);
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,grant_type:'authorization_code',code_verifier:verifier}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok||Number(response.headers.get('content-length')??0)>25000)throw new Error('Google unavailable');
 const reader=response.body?.getReader();if(!reader)throw new Error('Google unavailable');let text='',bytes=0;const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>25000){await reader.cancel();throw new Error('Google unavailable');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();
 const data=JSON.parse(text);if(typeof data.id_token!=='string')throw new Error('Google unavailable');
 onStage?.('id_token_verification');
 return verifyGoogleIdToken(data.id_token,nonce,config.clientId);
}
export function googleCookieName(kind:'flow'|'pending') { return (process.env.NODE_ENV==='production'?'__Host-':'')+'clinicai_google_'+kind; }
