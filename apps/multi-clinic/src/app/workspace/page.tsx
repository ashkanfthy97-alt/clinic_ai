import Link from "next/link";
import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import { ApiForm } from "@/components/api-form";

export const dynamic = "force-dynamic";
const labels = {
  owner: "مالک کلینیک",
  manager: "مدیر کلینیک",
  doctor: "پزشک",
  receptionist: "پذیرش",
  patient: "عضو",
};

export default async function WorkspacePage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (user.platformRole === "platform_admin") redirect("/workspace/platform");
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
      <ApiForm
        endpoint="/api/auth/logout"
        submitLabel="خروج از حساب"
        redirectTo="/login"
      />
    </section>
  );
}
