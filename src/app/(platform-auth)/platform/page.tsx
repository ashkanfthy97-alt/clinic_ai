import { PlatformManagementPanel } from "@/components/app/platform-management-panel";
import { getPlatformAdminSession, getPlatformDirectory } from "@/lib/platform-admin";
import { redirect } from "next/navigation";

export default async function PlatformDashboardPage() {
  const session = await getPlatformAdminSession();
  if (!session) redirect("/platform/login");
  const directory = await getPlatformDirectory(session);
  return <div className="space-y-6">
    <header><p className="text-sm font-medium text-brand">مدیریت سراسری</p><h1 className="mt-1 text-2xl font-bold">سوپرادمین</h1><p className="mt-2 text-sm leading-7 text-muted">مدیریت کلینیک‌ها و کارکنان با ثبت رویدادهای مدیریتی؛ دسترسی به پرونده‌های درمانی از این پنل وجود ندارد.</p></header>
    <PlatformManagementPanel directory={directory} />
  </div>;
}
