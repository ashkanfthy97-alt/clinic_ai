import "server-only";
import { db } from "@/db/client";
import { eq } from "drizzle-orm";
import { clinics } from "@/db/schema";
import { AuthorizationError } from "@/lib/auth/authorization";
import { requireClinicalAccess, type ClinicalActor } from "./access";
import { createClinicalNoteInTransaction, getClinicalNotes, appendClinicalNoteRevision } from "./records";
import { isSupportedSpecialty, validateSpecialtyValues, formatSpecialtyRecord, parseSpecialtyRecord, type SpecialtyName } from "./specialty-model";
export async function saveSpecialtyRecord(actor:ClinicalActor,input:{clinicId:string;patientId:string;appointmentId:string;specialty:SpecialtyName;values:unknown;noteId?:string}) {
 if(!isSupportedSpecialty(input.specialty))throw new Error("Invalid specialty");
 const values=validateSpecialtyValues(input.specialty,input.values), body=formatSpecialtyRecord(input.specialty,values);
 if(input.noteId){
  const notes=await getClinicalNotes(actor,input.patientId,input.clinicId,input.appointmentId);
  const note=notes.find(x=>x.id===input.noteId && x.specialty===input.specialty && parseSpecialtyRecord(input.specialty,x.revisions[0]?.body??""));
  if(!note)throw new AuthorizationError();
  return appendClinicalNoteRevision(actor,{clinicId:input.clinicId,patientId:input.patientId,noteId:note.id,body});
 }
 return db.transaction(async tx=>{
  const auth=await requireClinicalAccess(actor,input.patientId,input.clinicId,"write_note",tx,true,{appointmentId:input.appointmentId,lock:true});
  const [clinic]=await tx.select({specialty:clinics.treatmentCategory}).from(clinics).where(eq(clinics.id,input.clinicId)).limit(1);
  if(auth.specialty!==input.specialty || clinic?.specialty!==input.specialty)throw new AuthorizationError();
  return createClinicalNoteInTransaction(actor,{...input,body},tx);
 });
}
export async function listSpecialtyRecords(actor:ClinicalActor,input:{clinicId:string;patientId:string;appointmentId?:string;specialty:SpecialtyName}) {
 if(!isSupportedSpecialty(input.specialty))throw new Error("Invalid specialty");
 const notes=await getClinicalNotes(actor,input.patientId,input.clinicId,input.appointmentId);
 return notes.filter(note=>note.specialty===input.specialty).flatMap(note=>{
  const fields=parseSpecialtyRecord(input.specialty,note.revisions[0]?.body??"");
  return fields?[{id:note.id,appointmentId:note.appointmentId,createdAt:note.createdAt,revision:note.revisions[0].revision,values:fields,history:note.revisions.map(revision=>({revision:revision.revision,createdAt:revision.createdAt,body:revision.body}))}]:[];
 });
}
