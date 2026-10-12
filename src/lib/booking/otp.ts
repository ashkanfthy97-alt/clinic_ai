import "server-only";
import {randomBytes,randomInt,timingSafeEqual} from "node:crypto";
import {and,eq,gte,isNull,or,sql} from "drizzle-orm";
import {db} from "@/db";
import {publicOtpChallenges,publicBookingGrants} from "@/db/schema";
import {bookingHash} from "./identity";
import {normalizeBookingPhone,normalizeOtpCode,otpAllowed} from "./rules";
import {deliverOtp} from "./sms";
import {localBookingDemoOtp} from "./demo-otp";
type Purpose="booking"|"portal";
type Failure={ok:false;code:"invalid_phone"|"cooldown"|"rate_limit"|"sms_unavailable"|"invalid_code"|"unavailable"};
export function createOtpService(options:{send?:(phone:string,code:string)=>Promise<boolean>;now?:()=>Date}={}) {
 const now=()=>options.now?.()??new Date();
 return {
 async issue(rawPhone:string,purpose:Purpose,device:string,source:string,clinicId?:number):Promise<Failure|{ok:true;challengeId:string}>{
  const phone=normalizeBookingPhone(rawPhone);
  if(!phone)return {ok:false,code:"invalid_phone"};
  const date=now(),phoneHash=bookingHash("phone:"+phone),deviceHash=bookingHash("device:"+device),sourceHash=bookingHash("source:"+source);
  const challengeId=randomBytes(24).toString("hex"),demo=localBookingDemoOtp(),demoPhone=demo&&normalizeBookingPhone(demo.phone)===phone,code=demoPhone?demo.code:String(randomInt(0,1000000)).padStart(6,"0");
  try {
   const allowed=await db.transaction(async tx=>{
    for(const key of ["otp-phone:"+phoneHash,"otp-device:"+deviceHash,"otp-source:"+sourceHash].sort())await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key})::bigint)`);
    const recent=await tx.select().from(publicOtpChallenges).where(and(gte(publicOtpChallenges.createdAt,new Date(date.getTime()-3600000)),or(eq(publicOtpChallenges.phoneHash,phoneHash),eq(publicOtpChallenges.deviceHash,deviceHash),eq(publicOtpChallenges.sourceHash,sourceHash))));
    if(recent.some(r=>r.phoneHash===phoneHash&&date.getTime()-r.createdAt.getTime()<60000))return "cooldown" as const;
    if(recent.filter(r=>r.phoneHash===phoneHash).length>=5||recent.filter(r=>r.deviceHash===deviceHash).length>=10||recent.filter(r=>r.sourceHash===sourceHash).length>=(source==="unknown"?200:30))return "rate_limit" as const;
    await tx.update(publicOtpChallenges).set({consumedAt:date}).where(and(eq(publicOtpChallenges.phoneHash,phoneHash),eq(publicOtpChallenges.deviceHash,deviceHash),eq(publicOtpChallenges.purpose,purpose),isNull(publicOtpChallenges.consumedAt)));
    await tx.insert(publicOtpChallenges).values({id:challengeId,clinicId:clinicId??null,phone,phoneHash,deviceHash,sourceHash,purpose,codeHash:bookingHash("otp:"+challengeId+":"+code),expiresAt:new Date(date.getTime()+300000),createdAt:date});
    return null;
   });
   if(allowed)return {ok:false,code:allowed};
   if(!demoPhone&&!await (options.send??deliverOtp)(phone,code))return {ok:false,code:"sms_unavailable"};
   await db.update(publicOtpChallenges).set({delivered:true}).where(eq(publicOtpChallenges.id,challengeId));
   return {ok:true,challengeId};
  }catch{return {ok:false,code:"unavailable"};}
 },
 async verify(challengeId:string,rawCode:string,device:string):Promise<Failure|{ok:true;token:string;phone:string;purpose:Purpose;clinicId:number|null}>{
  const code=normalizeOtpCode(rawCode);
  if(!/^[a-f0-9]{48}$/.test(challengeId)||!code)return {ok:false,code:"invalid_code"};
  try{return await db.transaction(async tx=>{
   const date=now();
   const [challenge]=await tx.select().from(publicOtpChallenges).where(eq(publicOtpChallenges.id,challengeId)).for("update").limit(1);
   if(!challenge||challenge.deviceHash!==bookingHash("device:"+device)||!otpAllowed(challenge,date))return {ok:false as const,code:"invalid_code" as const};
   await tx.update(publicOtpChallenges).set({attempts:challenge.attempts+1}).where(eq(publicOtpChallenges.id,challengeId));
   const expected=bookingHash("otp:"+challengeId+":"+code);
   if(!timingSafeEqual(Buffer.from(expected),Buffer.from(challenge.codeHash)))return {ok:false as const,code:"invalid_code" as const};
   await tx.update(publicOtpChallenges).set({consumedAt:date}).where(eq(publicOtpChallenges.id,challengeId));
   const token=randomBytes(32).toString("hex");
   await tx.insert(publicBookingGrants).values({tokenHash:bookingHash("grant:"+token),clinicId:challenge.clinicId,phone:challenge.phone,deviceHash:challenge.deviceHash,purpose:challenge.purpose,expiresAt:new Date(date.getTime()+600000)});
   return {ok:true as const,token,phone:challenge.phone,purpose:challenge.purpose as Purpose,clinicId:challenge.clinicId};
  });}catch{return {ok:false,code:"unavailable"};}
 },
 };
}
