import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {eq} from "drizzle-orm";
import {db} from "@/db/client";
import {patientIdentities} from "@/db/schema";
import {patientSessionCookieName,resolvePatientSession} from "@/lib/patients/session";
import {decryptPatientPhone} from "@/lib/patients/phone";
import {genericFailure} from "@/lib/http";
export const runtime="nodejs";
export async function GET(){
 try{
  const token=(await cookies()).get(patientSessionCookieName())?.value;
  const identity=token?await resolvePatientSession(token):null;
  if(!identity)return genericFailure(401);
  const [patient]=await db.select({phone:patientIdentities.phoneCiphertext}).from(patientIdentities).where(eq(patientIdentities.id,identity.id)).limit(1);
  return NextResponse.json({patient:{id:identity.id,phoneVerified:identity.phoneVerified,mobile:patient?.phone?decryptPatientPhone(patient.phone):null}},{headers:{"Cache-Control":"no-store"}});
 }catch{return genericFailure(503)}
}
