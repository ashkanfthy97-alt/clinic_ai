import Link from "next/link";
import { PublicSearchForm } from "@/components/public-search";
import { listPublicClinicSearchResults } from "@/lib/tenancy/public";
import { normalizePublicSearchQuery } from "@/lib/tenancy/search";
import { getPublicClinic } from "@/lib/tenancy/public";
import { listPublicMedia } from "@/lib/platform/profiles";
import { ClinicSearchResults } from "@/components/clinic-search-results";
import styles from "@/components/supplementary-design.module.css";

export const dynamic = "force-dynamic";

export default async function ClinicListPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const input = typeof params.q === "string" ? params.q : "";
  const query = normalizePublicSearchQuery(input);
  const clinics = query === null ? [] : await listPublicClinicSearchResults(query);
  const photos = new Map(await Promise.all([...new Set(clinics.map(item => item.slug))].map(async slug => { const clinic = await getPublicClinic(slug); const media = clinic ? await listPublicMedia(clinic.id) : []; const first = media[0]; return [slug, first && clinic ? { src: `/api/clinics/${clinic.id}/media/${first.id}`, alt: first.decorative ? "" : first.alt } : null] as const; })));
  return <section className={styles.page}><div className={styles.heading}><div><p className="eyebrow">کلینیک‌های شبکه</p><h1>جست‌وجوی کلینیک</h1><p>کلینیک، مطب یا ساختمان پزشکان نزدیک خود را پیدا کنید.</p></div><Link className="button secondary" href="/patient">نوبت‌های من</Link></div><div className={styles.panel}>
    <PublicSearchForm query={query ?? ""} />
    </div>{query === null ? <p role="alert">عبارت جست‌وجو باید حداکثر ۱۲۰ نویسه باشد.</p> : clinics.length ? <ClinicSearchResults clinics={clinics.map(clinic=>({...clinic,image:photos.get(clinic.slug)??null}))}/> : <div className="empty-state" role="status"><h2>{query ? "نتیجه‌ای برای این جست‌وجو پیدا نشد" : "هنوز شعبه عمومی منتشر نشده است"}</h2><p>نام دیگری را امتحان کنید یا فهرست عمومی را ببینید.</p><Link className="text-link" href="/clinics">فهرست عمومی کلینیک‌ها</Link></div>}
    <Link className="text-link" href="/clinic-application">درخواست عضویت کلینیک</Link>
  </section>;
}
