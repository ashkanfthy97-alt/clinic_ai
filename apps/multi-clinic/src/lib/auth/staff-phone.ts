import 'server-only';
import {randomInt,timingSafeEqual} from 'node:crypto';
import {and,eq,gt,isNull} from 'drizzle-orm';
import {db} from '@/db/client';
import {users,sessions,staffVerifiedPhones} from '@/db/schema';
import {staffPhoneChallenges} from '@/db/staff-phone-schema';
import {getCurrentUser} from './session';
import {googleHash} from './google-protocol';
import {normalizeIranianMobile,encryptPatientPhone,patientPhoneLookupHash} from '@/lib/patients/phone';
import {smsProvider} from '@/lib/notifications/sms-provider';
import {consumeAuthRateLimit} from './rate-limit';
export async function verifyStaffPhone(body:Record<string,unknown>){
 const identity=await getCurrentUser(),mobile=normalizeIranianMobile(body.mobile);
 if(!identity||identity.platformRole!=='member'||!mobile)throw new Error('Unavailable');
 const lookup=patientPhoneLookupHash(mobile);
 if(body.action==='request'){
  if(!smsProvider.configured)throw new Error('Unavailable');
  for(const limit of [{scope:'sms_global',identifier:'otp_sms',maximum:100},{scope:'staff_phone_user',identifier:identity.id,maximum:5},{scope:'staff_phone_mobile',identifier:lookup,maximum:5}])if(!await consumeAuthRateLimit({...limit,windowMs:900000}))throw new Error('Unavailable');
  const code=String(randomInt(0,1000000)).padStart(6,'0'),codeHash=googleHash(`${identity.id}:${identity.sessionId}:${lookup}:${code}`);
  await db.insert(staffPhoneChallenges).values({userId:identity.id,sessionId:identity.sessionId,phoneLookupHash:lookup,phoneCiphertext:encryptPatientPhone(mobile),codeHash,attempts:0,expiresAt:new Date(Date.now()+300000)}).onConflictDoUpdate({target:staffPhoneChallenges.userId,set:{sessionId:identity.sessionId,phoneLookupHash:lookup,phoneCiphertext:encryptPatientPhone(mobile),codeHash,attempts:0,expiresAt:new Date(Date.now()+300000)}});
  try{await smsProvider.sendOtp(mobile,code);}catch{await db.delete(staffPhoneChallenges).where(and(eq(staffPhoneChallenges.userId,identity.id),eq(staffPhoneChallenges.codeHash,codeHash)));throw new Error('Unavailable');}
  return {ok:true,...(process.env.NODE_ENV!=='production'&&process.env.PATIENT_OTP_PROVIDER==='mock'?{developmentCode:code}:{})};
 }
 if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code))throw new Error('Invalid code');
 const valid=await db.transaction(async tx=>{
  const [user]=await tx.select().from(users).where(eq(users.id,identity.id)).for('no key update');
  const [session]=await tx.select().from(sessions).where(and(eq(sessions.id,identity.sessionId),isNull(sessions.revokedAt),gt(sessions.expiresAt,new Date()))).for('no key update');
  if(!user||user.disabledAt||user.platformRole!=='member'||!session)return false;
  const [proof]=await tx.select().from(staffPhoneChallenges).where(eq(staffPhoneChallenges.userId,identity.id)).for('update');
  if(!proof||proof.sessionId!==identity.sessionId||proof.phoneLookupHash!==lookup||proof.expiresAt<=new Date()||proof.attempts>=5)return false;
  if(!timingSafeEqual(Buffer.from(proof.codeHash,'hex'),Buffer.from(googleHash(`${identity.id}:${identity.sessionId}:${lookup}:${body.code}`),'hex'))){await tx.update(staffPhoneChallenges).set({attempts:proof.attempts+1}).where(eq(staffPhoneChallenges.userId,identity.id));return false;}
  const [existing]=await tx.select().from(staffVerifiedPhones).where(eq(staffVerifiedPhones.userId,identity.id));
  if(existing&&existing.phoneLookupHash!==lookup)throw new Error('Phone replacement requires support');
  await tx.insert(staffVerifiedPhones).values({userId:identity.id,phoneLookupHash:lookup,phoneCiphertext:proof.phoneCiphertext}).onConflictDoNothing({target:staffVerifiedPhones.userId});
  await tx.delete(staffPhoneChallenges).where(eq(staffPhoneChallenges.userId,identity.id));return true;
 });
 if(!valid)throw new Error('Invalid code');return {ok:true,verified:true};
}
