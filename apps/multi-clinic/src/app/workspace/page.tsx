import Link from "next/link";
import {GoogleSignIn} from "@/components/google-sign-in";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users, clinicApplications } from "@/db/schema";
import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import { ApiForm } from "@/components/api-form";

export const dynamic = "force-dynamic";
const labels = {
  owner: "مدیریت قدیمی؛ بدون دسترسی بالینی",
  manager: "مدیریت قدیمی؛ بدون دسترسی بالینی",
  doctor: "پزشک و مدیر مطب",
  receptionist: "منشی",
  patient: "عضو",
};

export default async function WorkspacePage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (user.platformRole === "platform_admin") redirect("/workspace/platform");
  const [account] = await db.select({ kind: users.accountKind }).from(users).where(eq(users.id, user.id)).limit(1);
  if (account?.kind === "doctor" && user.memberships.length === 0) redirect("/workspace/doctor");
  if (account?.kind === "doctor") {
    const [application] = await db.select({clinicId:clinicApplications.approvedClinicId}).from(clinicApplications).where(eq(clinicApplications.applicantUserId,user.id)).limit(1);
    const home = user.memberships.find(m=>m.clinicId===application?.clinicId && m.role==="doctor")
      ?? user.memberships.filter(m=>m.role==="doctor").sort((a,b)=>a.clinicId.localeCompare(b.clinicId))[0];
    if(home) redirect(`/workspace/clinics/${home.clinicId}`);
  }
  if (user.memberships.length === 1)
    redirect(`/workspace/clinics/${user.memberships[0].clinicId}`);
  return (
    <section className="wrap page-section">
      <h1>فضای همکاری شما</h1>
      <p>{user.displayName}، خوش آمدید.</p>
      {user.memberships.length ? (
        <div className="card-grid">
          {user.memberships.map((membership) => (
            <article className="entry-card" key={membership.clinicId}>
              <p className="eyebrow">{labels[membership.role]}</p>
              <h2>{membership.clinicName}</h2>
              <Link
                className="text-link"
                href={`/workspace/clinics/${membership.clinicId}`}
              >
                ورود به فضای کلینیک
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>عضویت فعالی در دسترس نیست</h2>
          <p>
            برای دسترسی به کلینیک، دعوت معتبر لازم است. کلینیک تعلیق‌شده در این
            بخش نمایش داده نمی‌شود.
          </p>
        </div>
      )}
      <Link className="text-link" href="/invitations/accept">
        پذیرش دعوت
      </Link>
      <GoogleSignIn roles={[account?.kind === "doctor" ? "doctor" : "receptionist"]} label="اتصال حساب گوگل با تأیید پیامک"/>
      <ApiForm
        endpoint="/api/auth/logout"
        submitLabel="خروج از حساب"
        redirectTo="/login"
      />
    </section>
  );
}
