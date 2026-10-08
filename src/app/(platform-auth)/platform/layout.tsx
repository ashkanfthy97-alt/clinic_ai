import { getPlatformAdminSession } from "@/lib/platform-admin";
import { logoutPlatformAdmin } from "@/app/actions/platform-auth";

export const metadata = { robots: { index: false, follow: false } };

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const session = await getPlatformAdminSession();
  return <div className="min-h-dvh bg-canvas text-ink" dir="rtl">
    <header className="border-b border-hairline bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-8">
        <div><p className="text-sm font-semibold text-brand">ClinicAI</p><p className="text-xs text-muted">{session ? `مدیریت پلتفرم · ${session.fullName}` : "ورود مدیر پلتفرم"}</p></div>
        {session && <form action={logoutPlatformAdmin}><button className="min-h-10 rounded-lg border border-hairline px-4 text-sm">خروج امن</button></form>}
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">{children}</main>
  </div>;
}
