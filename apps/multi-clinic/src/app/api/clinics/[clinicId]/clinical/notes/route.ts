import { NextResponse } from "next/server";
import { requireClinicMembership, AuthorizationError } from "@/lib/auth/authorization";
import { getClinicalNotes, createClinicalNote, appendClinicalNoteRevision } from "@/lib/clinical/records";
import { genericFailure, isUuid, isSameOriginMutation, readJsonObject, boundedText } from "@/lib/http";

export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  try {
    const { clinicId } = await context.params;
    const patientId = new URL(request.url).searchParams.get("patientId") ?? "";
    if (!isUuid(clinicId) || !isUuid(patientId)) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    const appointmentId = new URL(request.url).searchParams.get("appointmentId") ?? "";
    if (!isUuid(appointmentId)) return genericFailure();
    const notes = await getClinicalNotes(scope, patientId, clinicId, appointmentId);
    return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 503); }
}

export async function PATCH(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 16_384);
  if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params;
    const noteId = String(body.noteId ?? ""), patientId = String(body.patientId ?? ""), appointmentId = String(body.appointmentId ?? "");
    const noteBody = boundedText(body.body, 12000);
    if (!isUuid(clinicId) || !isUuid(noteId) || !isUuid(patientId) || !isUuid(appointmentId) || !noteBody) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    const notes = await getClinicalNotes(scope, patientId, clinicId, appointmentId);
    if (!notes.some((note) => note.id === noteId && note.appointmentId === appointmentId)) throw new AuthorizationError();
    const revision = await appendClinicalNoteRevision(scope, { clinicId, patientId, noteId, body: noteBody });
    return NextResponse.json({ ok: true, revision }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}

export async function POST(request: Request, context: { params: Promise<{ clinicId: string }> }) {
  if (!isSameOriginMutation(request)) return genericFailure(403);
  const body = await readJsonObject(request, 16_384);
  if (!body) return genericFailure();
  try {
    const { clinicId } = await context.params;
    if (!isUuid(clinicId)) return genericFailure();
    const scope = await requireClinicMembership(clinicId, ["doctor"]);
    const noteBody = boundedText(body.body, 12000);
    if (!noteBody) return genericFailure();
    const note = await createClinicalNote(scope, {
      clinicId, patientId: String(body.patientId ?? ""), appointmentId: String(body.appointmentId ?? ""),
      specialty: String(body.specialty ?? ""), body: noteBody,
    });
    return NextResponse.json({ ok: true, note }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return genericFailure(error instanceof AuthorizationError ? 403 : 400); }
}
