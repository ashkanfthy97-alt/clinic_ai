import Link from "next/link";
import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import {
  AuthorizationError,
  requireClinicMembership,
} from "@/lib/auth/authorization";
import { getClinicForMember, listClinicMembers } from "@/lib/tenancy/queries";
import { ApiForm } from "@/components/api-form";
import { listStaffInvitations } from "@/lib/clinics/operations";
import { getClinicAggregateReport, getClinicReadiness } from "@/lib/clinical/readiness";
import { AssistantPanel } from "@/components/assistant-panel";

export const dynamic = "force-dynamic";
const labels = {
  owner: "مالک کلینیک",
  manager: "مدیر کلینیک",
  doctor: "پزشک",
  receptionist: "پذیرش",
  patient: "عضو",
};

export default async function ClinicWorkspacePage({
  params,
}: {
  params: Promise<{ clinicId: string }>;
}) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const { clinicId } = await params;
  let scope;
  try {
    scope = await requireClinicMembership(clinicId, [
      "owner",
      "manager",
      "doctor",
      "receptionist",
    ]);
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/access-denied");
    throw new Error("Workspace unavailable");
  }
  const clinic = await getClinicForMember(scope);
  if (!clinic) redirect("/access-denied");
  const members = scope.role === "owner" ? await listClinicMembers(scope) : [];
  const invitations =
    scope.role === "owner" ? await listStaffInvitations(scope) : [];
  const readiness = ["owner", "manager"].includes(scope.role) ? await getClinicReadiness(scope) : null;
  const reportWindowEnd = new Date();
  const reportWindowStart = new Date(reportWindowEnd.getTime() - 30 * 86400_000);
  const report = ["owner", "manager"].includes(scope.role) ? await getClinicAggregateReport(scope, reportWindowStart, reportWindowEnd) : null;
  return (
    <section className="wrap page-section">
      <p className="eyebrow">فضای {labels[scope.role]}</p>
      <h1>{clinic.name}</h1>
      <p>
        {user.displayName}، دسترسی شما: {labels[scope.role]}
      </p>
      <nav aria-label="عملیات کلینیک">
        {[
          { path: "appointments", label: "برنامهٔ روزانه و نوبت‌ها" },
          { path: "branches", label: "شعبه‌ها" },
          { path: "practitioners", label: "پزشکان" },
          { path: "services", label: "خدمات" },
          { path: "schedules", label: "برنامه و زمان آزاد" },
          ...(scope.role === "doctor" ? [{ path: "clinical", label: "پرونده‌های درمانی مجاز" }] : []),
          ...(["owner", "manager", "receptionist"].includes(scope.role) ? [{ path: "requests", label: "درخواست‌های تماس" }] : []),
        ].map((item) => (
          <Link
            key={item.path}
            className="button secondary"
            href={`/workspace/clinics/${clinicId}/${item.path}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <article className="entry-card">
        <h2>اطلاعات کلینیک شما</h2>
        <p>{clinic.treatmentCategory}</p>
        <p>{clinic.description || "معرفی تکمیل نشده است."}</p>
        <Link className="text-link" href={`/clinics/${clinic.slug}`}>
          صفحه عمومی کلینیک
        </Link>
      </article>
      {readiness && report && (
        <section aria-labelledby="readiness-title" className="entry-card">
          <h2 id="readiness-title">آمادگی کلینیک</h2>
          <p>{readiness.publicListingReady ? "صفحهٔ عمومی آمادهٔ نمایش است." : "پروفایل عمومی هنوز منتشر نشده است."}</p>
          <p>{readiness.bookingReady ? "رزرو آنلاین آماده است." : "برای فعال‌شدن رزرو، موارد زیر را کامل کنید."}</p>
          <ul>{readiness.checks.map((check) => <li key={check.key}>{check.ready ? "✓" : "○"} {check.label}</li>)}</ul>
          <h3>گزارش تجمیعی ۳۰ روز اخیر</h3>
          <p>نوبت‌ها: {Object.values(report.appointments).reduce((sum, count) => sum + count, 0)} · درخواست‌های تماس: {Object.values(report.contactRequests).reduce((sum, count) => sum + count, 0)}</p>
        </section>
      )}
      {scope.role === "receptionist" && <AssistantPanel clinicId={clinicId} role="receptionist" />}
      {scope.role === "owner" && (
        <Link className="button" href={`/workspace/clinics/${clinicId}/media`}>
          ویرایش پروفایل و تصویرها
        </Link>
      )}
      {scope.role === "owner" ? (
        <div className="card-grid">
          <article className="entry-card">
            <h2>دعوت همکار</h2>
            <p>مدیر، پزشک یا پذیرش را برای همین کلینیک دعوت کنید.</p>
            <ApiForm
              endpoint={`/api/clinics/${scope.clinicId}/staff-invitations`}
              submitLabel="ساخت دعوت"
              successMessage="دعوت ساخته شد. کد را نزد خود نگه دارید."
              fields={[
                {
                  name: "email",
                  label: "ایمیل همکار",
                  type: "email",
                  required: true,
                  maxLength: 254,
                  direction: "ltr",
                },
                {
                  name: "role",
                  label: "نقش همکار",
                  type: "select",
                  required: true,
                  options: [
                    { value: "manager", label: "مدیر" },
                    { value: "doctor", label: "پزشک" },
                    { value: "receptionist", label: "پذیرش" },
                  ],
                },
              ]}
            />
          </article>
          <article className="entry-card">
            <h2>اعضای کلینیک</h2>
            {members.length ? (
              <ul className="member-list">
                {members.map((member) => (
                  <li key={member.userId}>
                    <strong>{member.displayName}</strong>
                    <span>
                      {labels[member.role]} ·{" "}
                      {member.active ? "فعال" : "غیرفعال"}
                    </span>
                    {member.active &&
                      member.role !== "owner" &&
                      member.role !== "patient" && (
                        <ApiForm
                          endpoint={`/api/clinics/${clinicId}/operations/memberships`}
                          submitLabel="غیرفعال‌کردن عضویت"
                          fixedValues={{ userId: member.userId }}
                          refresh
                        />
                      )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>عضوی وجود ندارد.</p>
            )}
          </article>
          <article className="entry-card">
            <h2>دعوت‌های کارکنان</h2>
            {invitations.length ? (
              invitations.map((invite) => (
                <div key={invite.id}>
                  <p dir="ltr">{invite.email}</p>
                  <p>
                    {labels[invite.role]} ·{" "}
                    {invite.expiresAt.toLocaleDateString("fa-IR")}
                  </p>
                  <ApiForm
                    endpoint={`/api/clinics/${clinicId}/operations/invitations`}
                    submitLabel="لغو دعوت"
                    fixedValues={{ inviteId: invite.id }}
                    refresh
                  />
                </div>
              ))
            ) : (
              <p>دعوت فعالی وجود ندارد.</p>
            )}
          </article>
        </div>
      ) : (
        <div className="empty-state">
          <h2>برنامه و خدمات کلینیک</h2>
          <p>
            برنامه و خدمات مجاز را از پیوندهای بالای صفحه ببینید. پزشک فقط
            برنامه خود را تغییر می‌دهد؛ پذیرش دسترسی مشاهده دارد.
          </p>
        </div>
      )}
      <Link className="text-link" href="/invitations/accept">
        پذیرش دعوت دیگر
      </Link>
      <ApiForm
        endpoint="/api/auth/logout"
        submitLabel="خروج از حساب"
        redirectTo="/login"
      />
    </section>
  );
}
