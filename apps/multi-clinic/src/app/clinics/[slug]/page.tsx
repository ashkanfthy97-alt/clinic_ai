import { InsuranceContractsSummary } from "@/components/insurance-fields";
import Image from "next/image";
import Link from "next/link";
import { UiIcon } from "@/components/ui-icon";
import styles from "@/components/supplementary-design.module.css";
import { listPublicMedia } from "@/lib/platform/profiles";
import { notFound } from "next/navigation";
import { getPublicClinic } from "@/lib/tenancy/public";
import { getPublicBookingCatalog } from "@/lib/tenancy/public";
import { BookingFlow } from "@/components/booking-flow";
import { AssistantPanel } from "@/components/assistant-panel";

export const dynamic = "force-dynamic";

export default async function ClinicPage({
  params, searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const prefill = Object.fromEntries(["branchId","practitionerId","serviceId","date","start"].flatMap(key=> typeof query[key]==="string" ? [[key,query[key] as string]] : []));
  const clinic = await getPublicClinic(slug);
  if (!clinic) notFound();
  const media = await listPublicMedia(clinic.id);
  const booking = await getPublicBookingCatalog(clinic.id);
  const cover = media[0];
  return <section className={styles.page}>
    <div className={styles.heading}><p>معرفی کلینیک و خدمات</p><Link href="/clinics">بازگشت به جست‌وجو ←</Link></div>
    <div className={styles.profile}><div className={styles.hero}>{cover ? <Image unoptimized src={`/api/clinics/${clinic.id}/media/${cover.id}`} alt={cover.decorative ? "" : cover.alt} width={1200} height={400}/> : <div className={styles.heroEmpty}><UiIcon name="building" size={65}/><span>تصویر عمومی کلینیک هنوز منتشر نشده است</span></div>}</div>
    <div className={styles.detailTitle}><div><h1>{clinic.name}</h1><p><UiIcon name="pin" size={16}/> {clinic.publicAddress || "نشانی عمومی هنوز ثبت نشده"}</p><div className={styles.tags}><span className={styles.tag}>{clinic.treatmentCategory}</span>{clinic.verifiedAttributes.includes("name")&&<span className={styles.tag}>نام عمومی تأییدشده</span>}</div></div><a className="button" href="#booking">رزرو نوبت</a></div>
    <nav className={styles.tabs} aria-label="بخش‌های معرفی کلینیک"><a href="#about">درباره کلینیک</a><a href="#services">خدمات</a><a href="#photos">تصاویر</a><a href="#contact">تماس و نشانی</a></nav></div>
    <div className={styles.columns}><div><article className={styles.panel} id="about"><h2 className={styles.infoTitle}><UiIcon name="building"/> درباره کلینیک</h2><p className="preserve-lines">{clinic.description || "معرفی کلینیک هنوز تکمیل نشده است."}</p><div className={styles.facts}><div className={styles.fact}><UiIcon name="building"/><strong>{booking.branches.length.toLocaleString("fa-IR")}</strong>شعبه منتشرشده</div><div className={styles.fact}><UiIcon name="users"/><strong>{new Set(booking.combinations.map(item=>item.practitionerId)).size.toLocaleString("fa-IR")}</strong>پزشک قابل رزرو</div><div className={styles.fact}><UiIcon name="calendar"/><strong>{new Set(booking.combinations.map(item=>item.serviceId)).size.toLocaleString("fa-IR")}</strong>خدمت قابل رزرو</div></div>
    {clinic.languages.length>0&&<p>زبان‌ها: {clinic.languages.join("، ")}{clinic.verifiedAttributes.includes("languages")?" · تأییدشده":" · طبق معرفی کلینیک"}</p>}{clinic.amenities.length>0&&<p>امکانات: {clinic.amenities.join("، ")}{clinic.verifiedAttributes.includes("amenities")?" · تأییدشده":" · طبق معرفی کلینیک"}</p>}</article>
    <article className={styles.panel}><InsuranceContractsSummary value={clinic.insuranceContracts}/></article><article className={styles.panel} id="services"><h2 className={styles.infoTitle}><UiIcon name="heart"/> خدمات کلینیک</h2><div className={styles.tags}>{[...new Map(booking.combinations.map(item=>[item.serviceId,item])).values()].map(item=><a href="#booking" className={styles.tag} key={item.serviceId}>{item.serviceName} · {item.durationMinutes.toLocaleString("fa-IR")} دقیقه</a>)}</div>{!booking.combinations.length&&<p>هنوز خدمت قابل رزروی منتشر نشده است.</p>}</article>
    <article className={styles.panel} id="photos"><h2 className={styles.infoTitle}>تصاویر کلینیک</h2>{media.length?<div className={styles.gallery}>{media.map(item=><Image key={item.id} unoptimized src={`/api/clinics/${clinic.id}/media/${item.id}`} alt={item.decorative?"":item.alt} width={600} height={400}/>)}</div>:<p>تصویر تأییدشده‌ای منتشر نشده است.</p>}</article>
    {clinic.faq.length>0&&<article className={styles.panel}><h2 className={styles.infoTitle}>پرسش‌های رایج</h2>{clinic.faq.map((item,index)=><details key={index}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</article>}</div>
    <aside className={styles.sticky}><article className={styles.panel} id="contact"><h2 className={styles.infoTitle}><UiIcon name="pin"/> تماس و نشانی</h2><p>{clinic.publicAddress||"نشانی عمومی منتشر نشده است."}</p>{clinic.publicPhone&&<a dir="ltr" href={`tel:${clinic.publicPhone}`}>{clinic.publicPhone}</a>}<p>برای نوبت یا درخواست تماس از فرم زیر استفاده کنید.</p><a className="button" href="#booking">انتخاب نوبت</a></article></aside></div>
    <div id="booking" className={styles.panel}><h2 className={styles.infoTitle}><UiIcon name="calendar"/> رزرو نوبت و درخواست تماس</h2><BookingFlow prefill={prefill} clinicId={clinic.id} branches={booking.branches} combinations={booking.combinations}/></div><AssistantPanel clinicId={clinic.id} role="patient"/>
  </section>;
}
