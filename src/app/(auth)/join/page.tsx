import type { Metadata } from "next";
import { ClinicInvitationAcceptForm } from "@/components/auth/clinic-invitation-accept-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "پذیرش دعوت همکاری | ClinicAI", robots: { index: false, follow: false } };

export default async function AcceptClinicInvitationPage() {
  const session = await getSession();
  return <main className="min-h-dvh bg-canvas px-4 py-10"><ClinicInvitationAcceptForm isAuthenticated={Boolean(session)} /></main>;
}
