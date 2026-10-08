import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getDoctorSchedule } from "@/lib/queries/availability";
import { getSession } from "@/lib/session";
import { t } from "@/lib/i18n";
import { AvailabilityEditor } from "./availability-editor";

export const metadata: Metadata = { title: t.availability.title };

export default async function AvailabilityPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "doctor") redirect("/appointments");
  const schedule = await getDoctorSchedule(session.userId, session.clinicId);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-h1 text-ink">{t.availability.title}</h1>
        <p className="mt-1 text-[15px] leading-7 text-muted">{t.availability.description}</p>
      </header>
      <AvailabilityEditor initialSchedule={schedule} />
    </div>
  );
}
