import { notFound, redirect } from "next/navigation";

import { getPatientAppointments, getPatientProfile } from "@/lib/queries/patients";
import { splitPatientAppointments } from "@/lib/patient-record-sections";
import { getSession } from "@/lib/session";
import { PatientAppointments } from "./patient-appointments";

export default async function PatientAppointmentsPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId: rawId } = await params;
  const patientId = Number(rawId);
  if (!Number.isSafeInteger(patientId) || patientId <= 0) notFound();

  const [patient, appointments, session] = await Promise.all([
    getPatientProfile(patientId),
    getPatientAppointments(patientId),
    getSession(),
  ]);
  if (!patient) notFound();
  if (!session) redirect("/login");

  const sections = splitPatientAppointments(appointments);
  return (
    <PatientAppointments
      upcoming={sections.upcoming}
      history={sections.history}
      canCancel={session.role === "receptionist"}
    />
  );
}
