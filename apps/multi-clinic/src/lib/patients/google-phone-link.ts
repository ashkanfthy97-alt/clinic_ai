import "server-only";
import {and,eq,gt,isNull,sql} from "drizzle-orm";
import {db} from "@/db/client";
import {googleAccounts,patientIdentities,patientSessions} from "@/db/schema";

// Both identities have been proved: a live Google patient session and an OTP for
// the destination phone. Never move clinical records or merge on an email.
export async function linkGooglePatientPhone(currentId:string,verifiedId:string,currentSessionId:string) {
 if(currentId===verifiedId)return;
 await db.transaction(async tx=>{
  const subjects=await tx.select({subject:googleAccounts.subject}).from(googleAccounts).where(eq(googleAccounts.patientId,currentId));
  for(const {subject} of subjects.sort((a,b)=>a.subject.localeCompare(b.subject)))await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${subject}))`);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`patient-phone-link:${verifiedId}`}))`);
  // Match Google sign-in's account-before-patient lock order.
  const linked=await tx.select().from(googleAccounts).where(eq(googleAccounts.patientId,currentId)).for('update');
  const [current]=await tx.select().from(patientIdentities).where(eq(patientIdentities.id,currentId)).for('update').limit(1);
  if(!current||current.disabledAt)throw new Error('Account unavailable');
  const [session]=await tx.select({id:patientSessions.id}).from(patientSessions).where(and(eq(patientSessions.id,currentSessionId),eq(patientSessions.patientId,currentId),isNull(patientSessions.revokedAt),gt(patientSessions.expiresAt,new Date()))).for('update').limit(1);
  if(!session)throw new Error('Session revoked');
  if(!linked.length)return; // Ordinary phone login can switch accounts normally.
  if(current.phoneLookupHash)throw new Error('Sign out before changing verified phone');
  const [target]=await tx.select().from(patientIdentities).where(eq(patientIdentities.id,verifiedId)).for('update').limit(1);
  if(!target||target.disabledAt||!target.phoneLookupHash)throw new Error('Phone unavailable');
  const [conflict]=await tx.select({subject:googleAccounts.subject}).from(googleAccounts).where(eq(googleAccounts.patientId,verifiedId)).limit(1);
  if(conflict)throw new Error('Phone already connected; sign in with the existing account');
  await tx.update(googleAccounts).set({patientId:verifiedId}).where(eq(googleAccounts.patientId,currentId));
  await tx.update(patientSessions).set({revokedAt:new Date()}).where(and(eq(patientSessions.patientId,currentId),isNull(patientSessions.revokedAt)));
 });
}
