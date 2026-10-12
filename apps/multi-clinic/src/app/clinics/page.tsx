import Link from "next/link";
import { listPublicClinics } from "@/lib/tenancy/public";

export const dynamic = "force-dynamic";

export default async function ClinicListPage() {
  const clinics = await listPublicClinics();
  return <section className="wrap page-section"><p className="eyebrow">کلینیک‌های شبکه</p><h1>شناخت خدمات، انتخاب آگاهانه</h1>
    <p>اطلاعات عمومی کلینیک‌های فعال شبکه سلامت</p>
    {clinics.length ? <div className="card-grid">{clinics.map((clinic) => <article className="entry-card" key={clinic.slug}>
      <p className="eyebrow">{clinic.treatmentCategory}</p><h2>{clinic.name}</h2><p>{clinic.description || "معرفی کلینیک هنوز تکمیل نشده است."}</p>
      <Link className="text-link" href={`/clinics/${clinic.slug}`}>مشاهده صفحه کلینیک</Link>
    </article>)}</div> : <div className="empty-state"><h2>هنوز کلینیک فعالی ثبت نشده است</h2><p>کلینیک‌ها پس از بررسی و تکمیل عضویت در این فهرست نمایش داده می‌شوند.</p></div>}
    <Link className="text-link" href="/clinic-application">درخواست عضویت کلینیک</Link>
  </section>;
}
