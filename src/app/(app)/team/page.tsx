import { notFound, redirect } from "next/navigation";
import { ClinicInvitationPanel } from "@/components/app/clinic-invitation-panel";
import { listClinicInvitations } from "@/app/actions/clinic-invitations";
import { getSession } from "@/lib/session";

export default async function ClinicTeamPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.clinicRole !== "owner") notFound();
  const invitations = await listClinicInvitations();
  return <div className="mx-auto max-w-6xl space-y-6">
    <header>
      <p className="text-sm font-medium text-brand">مدیریت مطب</p>
      <h1 className="mt-1 text-2xl font-bold text-ink">کادر مطب</h1>
      <p className="mt-2 text-sm leading-7 text-muted">دعوت‌ها به ایمیل مشخص و کلینیک جاری محدود هستند.</p>
    </header>
    <ClinicInvitationPanel initialInvitations={invitations} />
  </div>;
}
