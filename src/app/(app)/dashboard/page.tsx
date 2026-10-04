import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import { DoctorDashboard } from "./doctor-dashboard";
import { ReceptionistDashboard } from "./receptionist-dashboard";

export const metadata: Metadata = { title: t.nav.dashboard };

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "receptionist") return <ReceptionistDashboard />;
  return <DoctorDashboard dentistId={session.userId} />;
}
