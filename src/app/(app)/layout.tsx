import { redirect } from "next/navigation";

import { IconRail, MobileTabBar, Sidebar } from "@/components/layout/shell-nav";
import { Topbar } from "@/components/layout/topbar";
import { Toaster } from "@/components/ui/toast";
import { getAppointmentOptions } from "@/lib/queries/dashboard";
import { getSession } from "@/lib/session";

/**
 * App shell (DESIGN.md §4.1, IMPLEMENTATION.md Phase 2): sidebar on the
 * start (right) side in RTL, icon rail at 768–1279, drawer + bottom tab
 * bar <768. Server-side session guard — middleware already bounced
 * cookieless requests; the DB re-check here rejects forged cookies.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session) {
    // Cookie present but invalid/expired → middleware would have caught a
    // missing one; a forged one dies here on the DB re-check.
    redirect("/login");
  }

  const user = { fullName: session.fullName, role: session.role };
  const appointmentOptions = session.role === "receptionist"
    ? await getAppointmentOptions()
    : undefined;

  return (
    <div className="flex min-h-dvh">
      <Sidebar user={user} />
      <IconRail user={user} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} appointmentOptions={appointmentOptions} />
        <main id="main" className="flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
        <MobileTabBar user={user} />
      </div>
      <Toaster />
    </div>
  );
}
