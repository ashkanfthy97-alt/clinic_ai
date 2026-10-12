import { PublicSearchForm } from "@/components/public-search";
import Link from "next/link";

const steps = [
  { number: "۰۱", title: "آشنایی با کلینیک", text: "اطلاعات عمومی و خدمات هر کلینیک را در فضایی روشن و قابل فهم ببینید." },
  { number: "۰۲", title: "انتخاب آگاهانه", text: "با شناخت بهتر خدمات و تیم درمان، مسیر مناسب خود را پیدا کنید." },
  { number: "۰۳", title: "ارتباط منظم", text: "هر کلینیک فضای مستقل خود را برای معرفی و مدیریت خدمات خواهد داشت." },
];

export default function HomePage() {
  return (
    <>
      <section className="hero wrap" aria-labelledby="hero-title">
        <div className="hero-copy"><p className="eyebrow">مراقبت بهتر، از شناخت بهتر شروع می‌شود</p><h1 id="hero-title">یک مسیر روشن<br />برای <em>سلامت شما</em></h1><p className="intro">شبکه سلامت، فضایی برای آشنایی با کلینیک‌ها و خدمات آن‌ها؛ با اطلاعات روشن، دسترسی ساده و توجه به نیاز هر فرد.</p><PublicSearchForm /><div className="actions"><Link className="button" href="/clinics">مشاهده کلینیک‌ها <span aria-hidden="true">←</span></Link><Link className="text-link" href="/clinic-application">کلینیک خود را معرفی کنید</Link></div><p className="quiet">کلینیک‌ها پس از بررسی و پذیرش دعوت مالک در شبکه معرفی می‌شوند.</p></div>
        <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="care-symbol">✦</div><div className="art-note"><span className="dot" />در کنار هم، برای مراقبت بهتر</div><span className="art-label">سلامت، با نگاه انسانی</span></div>
      </section>
      <section className="approach wrap" id="approach" aria-labelledby="approach-title"><div className="section-heading"><p className="eyebrow">از آشنایی تا اطمینان</p><h2 id="approach-title">خدمات سلامت، قابل فهم و در دسترس</h2><p>برای تصمیم‌های مهم، اطلاعات روشن نقطه شروع خوبی است.</p></div><div className="steps">{steps.map((step) => <article key={step.number}><span className="step-number">{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></article>)}</div></section>
      <section className="entry-grid wrap" aria-label="مسیرهای دسترسی"><article className="entry-card clinic-entry" id="clinics"><p className="eyebrow">برای مدیران کلینیک</p><h2>کلینیک شما، با هویت خودش</h2><p>فضایی مستقل برای معرفی خدمات و تیم درمان. درخواست عضویت کلینیک برای بررسی مدیر پلتفرم ثبت می‌شود.</p><Link className="status" href="/clinic-application">ثبت درخواست کلینیک ←</Link></article><article className="entry-card" id="staff"><p className="eyebrow">برای تیم درمان</p><h2>همکاری در یک فضای منظم</h2><p>دسترسی کارکنان هر کلینیک با ورود به حساب و پذیرش دعوت معتبر فراهم می‌شود.</p><Link className="status" href="/login">ورود کارکنان ←</Link></article></section>
    </>
  );
}
