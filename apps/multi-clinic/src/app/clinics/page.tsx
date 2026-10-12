import Link from "next/link";
import { PublicSearchForm } from "@/components/public-search";
import { listPublicClinicSearchResults } from "@/lib/tenancy/public";
import { normalizePublicSearchQuery } from "@/lib/tenancy/search";

export const dynamic = "force-dynamic";

export default async function ClinicListPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const input = typeof params.q === "string" ? params.q : "";
  const query = normalizePublicSearchQuery(input);
  const clinics = query === null ? [] : await listPublicClinicSearchResults(query);
  return <section className="wrap page-section"><p className="eyebrow">کلینیک‌های شبکه</p><h1>کلینیک یا ساختمان پزشکان را پیدا کنید</h1>
    <PublicSearchForm query={query ?? ""} />
    {query === null ? <p role="alert">عبارت جست‌وجو باید حداکثر ۱۲۰ نویسه باشد.</p> : clinics.length ? <><p role="status">{clinics.length.toLocaleString("fa-IR")} شعبه یافت شد</p><div className="card-grid">{clinics.map((clinic) => <article className="entry-card" key={clinic.branchId}>
      <p className="eyebrow">{clinic.treatmentCategory}</p><h2>{clinic.name}</h2>
      <p>{clinic.branchName}</p>{clinic.buildingName && <p>ساختمان پزشکان: {clinic.buildingName}</p>}
      <p>{clinic.city} · {clinic.address}</p>
      <Link className="text-link" href={`/clinics/${clinic.slug}`}>مشاهده صفحه کلینیک</Link>
    </article>)}</div></> : <div className="empty-state" role="status"><h2>{query ? "نتیجه‌ای برای این جست‌وجو پیدا نشد" : "هنوز شعبه عمومی منتشر نشده است"}</h2><p>نام دیگری را امتحان کنید یا فهرست عمومی را ببینید.</p><Link className="text-link" href="/clinics">فهرست عمومی کلینیک‌ها</Link></div>}
    <Link className="text-link" href="/clinic-application">درخواست عضویت کلینیک</Link>
  </section>;
}
