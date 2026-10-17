import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { googleAccounts, googleAttempts, googlePending, staffVerifiedPhones, users, sessions, patientIdentities, auditEvents } from "@/db/schema";
import { authorizationUrl, googleHash, opaque, openVerifier, sealVerifier, type GoogleRole } from "./google-protocol";
import { createSession, type CurrentUser } from "./session";
import { createPatientSession } from "@/lib/patients/session";
import { encryptPatientPhone, normalizeIranianMobile, patientPhoneLookupHash } from "@/lib/patients/phone";
import { smsProvider } from "@/lib/notifications/sms-provider";
import { consumeAuthRateLimit } from "./rate-limit";
export type GoogleIdentity = {subject:string;email:string;displayName:string};
export async function startGoogle(origin:string,role:GoogleRole,user:CurrentUser|null) {
 if(user?.platformRole==='platform_admin')throw new Error('Google unavailable');
 const state=opaque(),browser=opaque(),nonce=opaque(),verifier=opaque();
 const url=authorizationUrl(origin,state,nonce,verifier);
 await db.insert(googleAttempts).values({stateHash:googleHash(state),browserHash:googleHash(browser),nonce,verifierCiphertext:sealVerifier(verifier),role,origin,linkUserId:role!=='patient'?user?.id:null,linkSessionId:role!=='patient'?user?.sessionId:null,expiresAt:new Date(Date.now()+600000)});
 return {url,browser};
}
export async function consumeGoogleAttempt(origin:string,state:string,browser:string) {
 if(!/^[A-Za-z0-9_-]{43}$/.test(state)||!/^[A-Za-z0-9_-]{43}$/.test(browser))throw new Error('Invalid identity');
 const [attempt]=await db.update(googleAttempts).set({consumedAt:new Date()}).where(and(eq(googleAttempts.stateHash,googleHash(state)),eq(googleAttempts.browserHash,googleHash(browser)),eq(googleAttempts.origin,origin),isNull(googleAttempts.consumedAt),gt(googleAttempts.expiresAt,new Date()))).returning();
 if(!attempt)throw new Error('Invalid identity');
 return {...attempt,verifier:openVerifier(attempt.verifierCiphertext)};
}
export async function createGooglePending(attempt:Awaited<ReturnType<typeof consumeGoogleAttempt>>,identity:GoogleIdentity) {
 const token=opaque();await db.insert(googlePending).values({tokenHash:googleHash(token),...identity,role:attempt.role,origin:attempt.origin,linkUserId:attempt.linkUserId,linkSessionId:attempt.linkSessionId,expiresAt:new Date(Date.now()+900000)});return token;
}
export async function pendingGoogle(token:string,origin:string) {
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [pending]=await db.select().from(googlePending).where(and(eq(googlePending.tokenHash,googleHash(token)),eq(googlePending.origin,origin),isNull(googlePending.consumedAt),gt(googlePending.expiresAt,new Date()))).limit(1);return pending??null;
}
export async function requestGooglePhone(token:string,origin:string,rawMobile:unknown) {
 const pending=await pendingGoogle(token,origin),mobile=normalizeIranianMobile(rawMobile);
 if(!pending||!mobile||!smsProvider.configured)throw new Error('Verification unavailable');
 const lookup=patientPhoneLookupHash(mobile);
 for(const limit of [{scope:'sms_global',identifier:'otp_sms',maximum:100},{scope:'google_sms_phone',identifier:lookup,maximum:5},{scope:'google_sms_pending',identifier:pending.id,maximum:5}])if(!await consumeAuthRateLimit({...limit,windowMs:900000}))throw new Error('Verification unavailable');
 const code=String(randomInt(0,1000000)).padStart(6,'0'),codeHash=googleHash(`${pending.id}:${lookup}:${code}`);
 const [updated]=await db.update(googlePending).set({phoneLookupHash:lookup,phoneCiphertext:encryptPatientPhone(mobile),codeHash,codeExpiresAt:new Date(Date.now()+300000),codeAttempts:0}).where(and(eq(googlePending.id,pending.id),isNull(googlePending.consumedAt),gt(googlePending.expiresAt,new Date()))).returning({id:googlePending.id});
 if(!updated)throw new Error('Verification unavailable');
 try{await smsProvider.sendOtp(mobile,code);}catch{await db.update(googlePending).set({codeHash:null}).where(and(eq(googlePending.id,pending.id),eq(googlePending.codeHash,codeHash)));throw new Error('Verification unavailable');}
 return {ok:true, ...(process.env.NODE_ENV!=='production'&&process.env.PATIENT_OTP_PROVIDER==='mock'?{developmentCode:code}:{})};
}
export async function finishGoogle(token:string,origin:string,body:Record<string,unknown>) {
 if(body.action==='login')return completeGoogleLogin(token,origin,body);
 if(body.consentAccepted!=='yes'||typeof body.code!=='string'||!/^\d{6}$/.test(body.code))throw new Error('Invalid verification');
 const mobile=normalizeIranianMobile(body.mobile);if(!mobile)throw new Error('Invalid verification');
 const lookup=patientPhoneLookupHash(mobile);
 const result=await db.transaction(async tx=>{
  const [pending]=await tx.select().from(googlePending).where(and(eq(googlePending.tokenHash,googleHash(token)),eq(googlePending.origin,origin),isNull(googlePending.consumedAt),gt(googlePending.expiresAt,new Date()))).for('update').limit(1);
  if(!pending||pending.phoneLookupHash!==lookup||!pending.codeHash||!pending.codeExpiresAt||pending.codeExpiresAt<=new Date()||pending.codeAttempts>=5)return null;
  const expected=Buffer.from(pending.codeHash,'hex'),actual=Buffer.from(googleHash(`${pending.id}:${lookup}:${body.code}`),'hex');
  if(!timingSafeEqual(expected,actual)){await tx.update(googlePending).set({codeAttempts:pending.codeAttempts+1}).where(eq(googlePending.id,pending.id));return null;}
  let [account]=await tx.select().from(googleAccounts).where(eq(googleAccounts.subject,pending.subject)).for('update').limit(1);
  let userId:string|null=null,patientId:string|null=null;
  if(pending.role==='patient'){
   let [patient]=await tx.select().from(patientIdentities).where(eq(patientIdentities.phoneLookupHash,lookup)).for('update').limit(1);
   if(!patient){await tx.insert(patientIdentities).values({phoneLookupHash:lookup,phoneCiphertext:encryptPatientPhone(mobile)}).onConflictDoNothing();[patient]=await tx.select().from(patientIdentities).where(eq(patientIdentities.phoneLookupHash,lookup)).for('update').limit(1);}
   if(!patient||patient.disabledAt||(account?.patientId&&account.patientId!==patient.id))throw new Error('Invalid identity');patientId=patient.id;
  }else{
   userId=account?.userId??pending.linkUserId;
   if(pending.linkUserId&&userId!==pending.linkUserId)throw new Error('Invalid identity');
   if(userId){
    const [user]=await tx.select().from(users).where(eq(users.id,userId)).for('no key update').limit(1);
    if(!user||user.disabledAt||user.platformRole!=='member'||(pending.role==='doctor'&&user.accountKind!=='doctor'))throw new Error('Invalid identity');
    if(pending.linkUserId){const [session]=await tx.select().from(sessions).where(and(eq(sessions.id,pending.linkSessionId!),eq(sessions.userId,userId),isNull(sessions.revokedAt),gt(sessions.expiresAt,new Date()))).for('no key update').limit(1);if(!session||user.email!==pending.email)throw new Error('Invalid identity');}
    const [phone]=await tx.select().from(staffVerifiedPhones).where(eq(staffVerifiedPhones.userId,userId));if(phone&&phone.phoneLookupHash!==lookup)throw new Error('Invalid identity');
   }else{
    const [existing]=await tx.select({id:users.id}).from(users).where(eq(users.email,pending.email)).limit(1);if(existing)throw new Error('Existing account requires explicit linking');
    const license=typeof body.medicalLicenseNumber==='string'?body.medicalLicenseNumber.trim():'';
    if(pending.role==='doctor'&&!/^[0-9۰-۹]{3,12}$/.test(license))throw new Error('Medical license required');
    const [user]=await tx.insert(users).values({email:pending.email,displayName:pending.displayName,platformRole:'member',accountKind:pending.role==='doctor'?'doctor':'staff',medicalLicenseNumber:pending.role==='doctor'?license:null}).returning({id:users.id});userId=user.id;
   }
   await tx.insert(staffVerifiedPhones).values({userId,phoneLookupHash:lookup,phoneCiphertext:encryptPatientPhone(mobile)}).onConflictDoNothing({target:staffVerifiedPhones.userId});
   const [savedPhone]=await tx.select().from(staffVerifiedPhones).where(eq(staffVerifiedPhones.userId,userId));if(savedPhone?.phoneLookupHash!==lookup)throw new Error('Invalid identity');
  }
  if(!account){const [created]=await tx.insert(googleAccounts).values({subject:pending.subject,userId,patientId}).onConflictDoNothing().returning();if(!created)throw new Error('Identity changed; retry');account=created;}
  else if(userId&&!account.userId)await tx.update(googleAccounts).set({userId}).where(eq(googleAccounts.subject,pending.subject));
  else if(patientId&&!account.patientId)await tx.update(googleAccounts).set({patientId}).where(eq(googleAccounts.subject,pending.subject));
  await tx.update(googlePending).set({consumedAt:new Date(),codeHash:null,phoneCiphertext:null}).where(eq(googlePending.id,pending.id));
  await tx.insert(auditEvents).values({actorUserId:userId,action:'auth.google.phone_verified',targetType:patientId?'patient':'user',targetId:patientId??userId});
  const session=patientId?await createPatientSession(patientId,tx):await createSession(userId!,false,tx);
  return {kind:patientId?'patient' as const:'staff' as const,...session,redirect:patientId?'/patient':'/workspace'};
 });
 if(!result)throw new Error('Invalid verification');
 return result;
}

// Authentication proves Google ownership. Phone proof is collected only when a
// patient books or a doctor submits their clinic application.
export async function completeGoogleLogin(token:string,origin:string,body:Record<string,unknown>) {
 if(body.consentAccepted!=='yes'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('Consent required');
 return db.transaction(async tx=>{
  const [pending]=await tx.select().from(googlePending).where(and(eq(googlePending.tokenHash,googleHash(token)),eq(googlePending.origin,origin),isNull(googlePending.consumedAt),gt(googlePending.expiresAt,new Date()))).for('update').limit(1);
  if(!pending)throw new Error('Identity expired');
  // Serialize callbacks for the same Google subject, including first sign-in.
  await tx.execute((await import('drizzle-orm')).sql`select pg_advisory_xact_lock(hashtext(${pending.subject}))`);
  const [account]=await tx.select().from(googleAccounts).where(eq(googleAccounts.subject,pending.subject)).for('update').limit(1);
  let userId:string|null=null,patientId:string|null=null;
  if(pending.role==='patient'){
   patientId=account?.patientId??null;
   if(patientId){
    const [patient]=await tx.select().from(patientIdentities).where(eq(patientIdentities.id,patientId)).for('no key update').limit(1);
    if(!patient||patient.disabledAt)throw new Error('Identity unavailable');
   }else{
    const [patient]=await tx.insert(patientIdentities).values({}).returning({id:patientIdentities.id});patientId=patient.id;
   }
  }else{
   userId=account?.userId??pending.linkUserId;
   if(pending.linkUserId&&userId!==pending.linkUserId)throw new Error('Identity mismatch');
   if(userId){
    const [user]=await tx.select().from(users).where(eq(users.id,userId)).for('no key update').limit(1);
    if(!user||user.disabledAt||user.platformRole!=='member'||(pending.role==='doctor'&&user.accountKind!=='doctor'))throw new Error('Identity unavailable');
    if(pending.linkUserId){
     const [session]=await tx.select().from(sessions).where(and(eq(sessions.id,pending.linkSessionId!),eq(sessions.userId,userId),isNull(sessions.revokedAt),gt(sessions.expiresAt,new Date()))).for('no key update').limit(1);
     if(!session||user.email!==pending.email)throw new Error('Link requires active account');
    }
   }else{
    const [existing]=await tx.select({id:users.id,platformRole:users.platformRole}).from(users).where(eq(users.email,pending.email)).limit(1);
    if(existing)throw new Error(existing.platformRole==='platform_admin'?'GOOGLE_ADMIN_PASSWORD_REQUIRED':'GOOGLE_LINK_REQUIRED');
    const [user]=await tx.insert(users).values({email:pending.email,displayName:pending.displayName,platformRole:'member',accountKind:pending.role==='doctor'?'doctor':'staff'}).returning({id:users.id});userId=user.id;
   }
  }
  if(!account)await tx.insert(googleAccounts).values({subject:pending.subject,userId,patientId});
  else await tx.update(googleAccounts).set({...(userId?{userId}:{}),...(patientId?{patientId}:{})}).where(eq(googleAccounts.subject,pending.subject));
  await tx.update(googlePending).set({consumedAt:new Date(),codeHash:null,phoneCiphertext:null}).where(eq(googlePending.id,pending.id));
  await tx.insert(auditEvents).values({actorUserId:userId,action:'auth.google.signed_in',targetType:patientId?'patient':'user',targetId:patientId??userId});
  const session=patientId?await createPatientSession(patientId,tx):await createSession(userId!,false,tx);
  return {kind:patientId?'patient' as const:'staff' as const,...session,redirect:patientId?'/patient':'/workspace'};
 });
}
