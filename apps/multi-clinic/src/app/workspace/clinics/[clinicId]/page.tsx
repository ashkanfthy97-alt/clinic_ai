import Link from "next/link";
import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import {
  AuthorizationError,
  requireClinicMembership,
} from "@/lib/auth/authorization";
import { getClinicForMember, listClinicMembers } from "@/lib/tenancy/queries";
import { ApiForm } from "@/components/api-form";

export const dynamic = "force-dynamic";
const labels = {
  owner: "مدیر کلینیک",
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
  return (
    <section className="wrap page-section">
      <p className="eyebrow">فضای {labels[scope.role]}</p>
      <h1>{clinic.name}</h1>
      <p>
        {user.displayName}، دسترسی شما: {labels[scope.role]}
      </p>
      <article className="entry-card">
        <h2>اطلاعات کلینیک شما</h2>
        <p>{clinic.treatmentCategory}</p>
        <p>{clinic.description || "معرفی تکمیل نشده است."}</p>
        <Link className="text-link" href={`/clinics/${clinic.slug}`}>
          صفحه عمومی کلینیک
        </Link>
      </article>
      {scope.role === "owner" && (
        <Link className="button" href={`/workspace/clinics/${clinicId}/media`}>
          ویرایش پروفایل و تصویرها
        </Link>
      )}
      {scope.role === "owner" ? (
        <div className="card-grid">
          <article className="entry-card">
            <h2>دعوت همکار</h2>
            <p>فقط پزشک یا پذیرش را برای همین کلینیک دعوت کنید.</p>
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
                  </li>
                ))}
              </ul>
            ) : (
              <p>عضوی وجود ندارد.</p>
            )}
          </article>
        </div>
      ) : (
        <div className="empty-state">
          <h2>فضای همکاری در حال تکمیل است</h2>
          <p>
            این نسخه فقط اطلاعات پایه کلینیک شما را نمایش می‌دهد. پرونده، نوبت و
            خدمات بالینی فعال نیست.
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
