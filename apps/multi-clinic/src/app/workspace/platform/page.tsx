import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import { listPendingApplications } from "@/lib/platform/applications";
import { ApiForm } from "@/components/api-form";

export const dynamic = "force-dynamic";

export default async function PlatformWorkspacePage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (user.platformRole !== "platform_admin") redirect("/access-denied");
  const applications = await listPendingApplications();
  return <section className="wrap page-section"><p className="eyebrow">مدیریت پلتفرم</p><h1>بررسی درخواست‌های کلینیک</h1><p>{user.displayName}، فقط درخواست‌های در انتظار بررسی در این فهرست هستند.</p>
    {applications.length ? <div className="card-grid">{applications.map((application) => <article className="entry-card" key={application.id}>
      <p className="eyebrow">{application.treatmentCategory}</p><h2>{application.clinicName}</h2><p className="preserve-lines">{application.description}</p>
      <dl><dt>مسئول درخواست</dt><dd>{application.contactName}</dd><dt>ایمیل دریافت دعوت مالک</dt><dd dir="ltr">{application.contactEmail}</dd><dt>نشانی عمومی پیشنهادی</dt><dd>{application.publicAddress || "ثبت نشده"}</dd></dl>
      <p className="quiet">تأیید، کلینیک در انتظار راه‌اندازی و دعوت مالک می‌سازد. کلینیک پس از پذیرش دعوت فعال می‌شود.</p>
      <ApiForm endpoint={`/api/platform/clinic-applications/${application.id}/review`} submitLabel="تأیید و ساخت دعوت مالک" fixedValues={{ decision: "approve" }}
        successMessage="درخواست تأیید شد. کد دعوت را از مسیر مورد اعتماد به مسئول درخواست بدهید." fields={[
          { name: "slug", label: "شناسه عمومی یکتا (حروف کوچک انگلیسی، عدد و خط تیره)", required: true, maxLength: 80, direction: "ltr", value: application.requestedSlug ?? "" },
        ]} />
      <ApiForm endpoint={`/api/platform/clinic-applications/${application.id}/review`} submitLabel="رد درخواست" fixedValues={{ decision: "reject" }} successMessage="درخواست رد شد." refresh />
    </article>)}</div> : <div className="empty-state"><h2>درخواستی در انتظار بررسی نیست</h2><p>درخواست‌های تازه اینجا نمایش داده می‌شوند.</p></div>}
    <ApiForm endpoint="/api/auth/logout" submitLabel="خروج از حساب" redirectTo="/login" />
  </section>;
}
