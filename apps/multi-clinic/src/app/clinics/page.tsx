import {BASE_INSURERS,SUPPLEMENTARY_INSURERS,validInsuranceSearchFilters} from "@/lib/insurance";
import Link from "next/link";
import { PublicSearchForm } from "@/components/public-search";
import { listPublicClinicSearchResults } from "@/lib/tenancy/public";
import { normalizePublicSearchQuery } from "@/lib/tenancy/search";
import { getPublicClinic } from "@/lib/tenancy/public";
import { listPublicMedia } from "@/lib/platform/profiles";
import { ClinicSearchResults } from "@/components/clinic-search-results";
import styles from "@/components/supplementary-design.module.css";

export const dynamic = "force-dynamic";

export default async function ClinicListPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; baseInsurance?:string|string[]; supplementaryInsurance?:string|string[] }> }) {
  const params = await searchParams;
  const input = typeof params.q === "string" ? params.q : "";
  const query = normalizePublicSearchQuery(input);
  const filters={baseInsurance:params.baseInsurance,supplementaryInsurance:params.supplementaryInsurance};
  const validFilters=validInsuranceSearchFilters(filters);
  const baseInsurance=typeof params.baseInsurance==="string"?params.baseInsurance:"",supplementaryInsurance=typeof params.supplementaryInsurance==="string"?params.supplementaryInsurance:"";
  const clinics = query === null || !validFilters ? [] : await listPublicClinicSearchResults(query,100,filters);
  const photos = new Map(await Promise.all([...new Set(clinics.map(item => item.slug))].map(async slug => { const clinic = await getPublicClinic(slug); const media = clinic ? await listPublicMedia(clinic.id) : []; const first = media[0]; return [slug, first && clinic ? { src: `/api/clinics/${clinic.id}/media/${first.id}`, alt: first.decorative ? "" : first.alt } : null] as const; })));
  return <section className={styles.page}><div className={styles.heading}><div><p className="eyebrow">کلینیک‌های شبکه</p><h1>جست‌وجوی کلینیک</h1><p>کلینیک، مطب یا ساختمان پزشکان نزدیک خود را پیدا کنید.</p></div><Link className="button secondary" href="/patient">نوبت‌های من</Link></div><div className={styles.panel}>
    <PublicSearchForm query={query ?? ""} baseInsurance={baseInsurance} supplementaryInsurance={supplementaryInsurance}/>
    <form action="/clinics" method="get" className={styles.filters}><input type="hidden" name="q" value={query??""}/><label>بیمه پایه<select name="baseInsurance" defaultValue={baseInsurance}><option value="">همه بیمه‌ها</option>{BASE_INSURERS.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>بیمه تکمیلی<select name="supplementaryInsurance" defaultValue={supplementaryInsurance}><option value="">همه بیمه‌ها</option>{SUPPLEMENTARY_INSURERS.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button className="button" type="submit">اعمال فیلتر بیمه</button><Link className="button secondary" href={`/clinics?q=${encodeURIComponent(query??"")}`}>پاک‌کردن فیلتر بیمه</Link></form>
    {!validFilters&&<p role="alert">فیلتر بیمه معتبر نیست. بیمه را از فهرست انتخاب کنید.</p>}
    </div>{query === null ? <p role="alert">عبارت جست‌وجو باید حداکثر ۱۲۰ نویسه باشد.</p> : clinics.length ? <ClinicSearchResults clinics={clinics.map(clinic=>({...clinic,image:photos.get(clinic.slug)??null}))}/> : <div className="empty-state" role="status"><h2>{query ? "نتیجه‌ای برای این جست‌وجو پیدا نشد" : "هنوز شعبه عمومی منتشر نشده است"}</h2><p>نام دیگری را امتحان کنید یا فهرست عمومی را ببینید.</p><Link className="text-link" href="/clinics">فهرست عمومی کلینیک‌ها</Link></div>}
    <Link className="text-link" href="/clinic-application">درخواست عضویت کلینیک</Link>
  </section>;
}
