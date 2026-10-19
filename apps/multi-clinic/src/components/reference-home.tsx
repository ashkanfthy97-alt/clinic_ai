import Link from 'next/link';
import Image from 'next/image';
import { PublicSearchForm } from '@/components/public-search';
import { UiIcon } from '@/components/ui-icon';
import { AppointmentChatTrigger } from '@/components/floating-appointment-chat';

type HomeClinic = {id:string;slug:string;name:string;treatmentCategory:string;publicAddress:string|null;image?:{src:string;alt:string}|null};
export default function ReferenceHome({clinics=[],demoPreview=false}:{demoPreview?:boolean;clinics?:HomeClinic[]}){
 return <div className="reference-home">
  <section className="care-hero">
   <div className="care-hero-inner wrap">
    <div className="care-hero-copy">
     <span className="care-eyebrow"><span/>از انتخاب کلینیک تا دریافت نوبت</span>
     <h1>قدم بعدی برای سلامت شما،<br/><em>همین‌جا شروع می‌شود.</em></h1>
     <p className="care-hero-intro">کلینیک یا ساختمان پزشکان موردنظرتان را پیدا کنید؛ خدمات و بیمه‌ها را ببینید و زمان مناسب خود را انتخاب کنید.</p>
     <div className="care-search-card"><PublicSearchForm/><Link className="care-insurance-link" href="/clinics"><UiIcon name="filter" size={17}/>جست‌وجو با فیلتر شهر، تخصص و بیمه<UiIcon name="arrow" size={16}/></Link></div>
     <nav className="specialty-chips" aria-label="انتخاب تخصص">{[['دندان‌پزشکی','tooth'],['غربالگری','heart'],['فیزیوتراپی','users'],['داخلی','document']].map(([label,icon])=><Link key={label} href={'/clinics?q='+encodeURIComponent(label)}><UiIcon name={icon} size={19}/>{label}</Link>)}</nav>
    </div>
    <aside className="care-hero-visual" aria-label="مسیر دریافت نوبت">
     <div className="care-visual-orbit" aria-hidden="true"/>
     <div className="care-visual-brand"><Image src="/brand/clinic-ai-logo-3d.webp" alt="Clinic AI" width={244} height={210} priority unoptimized/><span>مراقبت، با یک انتخاب آگاهانه</span></div>
     <div className="care-step-card care-step-find"><span className="care-step-icon"><UiIcon name="search" size={22}/></span><div><b>کلینیک دلخواه شما</b><small>جست‌وجو، بررسی خدمات و بیمه‌ها</small></div><span className="care-step-number">۱</span></div>
     <div className="care-step-card care-step-book"><span className="care-step-icon"><UiIcon name="calendar" size={22}/></span><div><b>نوبتی هماهنگ با برنامه شما</b><small>انتخاب زمان یا درخواست تماس</small></div><span className="care-step-number">۲</span></div>
     <AppointmentChatTrigger/>
    </aside>
   </div>
  </section>
  <section className="care-journey wrap" aria-label="مراحل دریافت نوبت">{[['search','پیدا کنید','کلینیک‌ها و ساختمان‌های پزشکان را جست‌وجو کنید.'],['document','بررسی کنید','خدمات، نشانی و بیمه‌های هر مجموعه را ببینید.'],['calendar','نوبت بگیرید','زمان مناسب را انتخاب یا درخواست تماس ثبت کنید.']].map(([icon,title,description],index)=><article key={icon}><span className="care-journey-icon"><UiIcon name={icon} size={24}/></span><div><b><span>{(index+1).toLocaleString('fa-IR')}. </span>{title}</b><p>{description}</p></div></article>)}</section>
  <section className="reference-featured wrap"><header><div><span className="care-section-kicker">انتخاب و دریافت نوبت</span><h2>با کلینیک‌ها آشنا شوید</h2><p>خدمات و اطلاعات مجموعه‌های منتشرشده را بررسی کنید.</p></div><Link className="button secondary" href="/clinics">همه کلینیک‌ها<UiIcon name="arrow" size={18}/></Link></header><div className="home-clinic-grid">{clinics.map(clinic=><article className="photo-clinic-card" key={clinic.id}><div className={'clinic-photo '+(!clinic.image&&demoPreview?'photo-'+(({'دندان‌پزشکی':1,'فیزیوتراپی':3,'غربالگری':0,'داخلی':2} as Record<string,number>)[clinic.treatmentCategory]??2):'clinic-photo-plain')}>{clinic.image?<Image src={clinic.image.src} alt={clinic.image.alt} width={380} height={220} unoptimized/>:demoPreview?<span className="photo-badge">تصویر نمایشی</span>:<span className="clinic-photo-placeholder"><UiIcon name="building" size={36}/>تصویر منتشر نشده است</span>}<span className="specialty-tag">{clinic.treatmentCategory}</span></div><div className="photo-clinic-body"><h3><Link href={'/clinics/'+clinic.slug}>{clinic.name}</Link></h3><p><UiIcon name="pin" size={16}/>{clinic.publicAddress||'نشانی در صفحهٔ کلینیک'}</p><div className="clinic-card-actions"><Link href={'/clinics/'+clinic.slug} className="button"><UiIcon name="calendar" size={17}/>مشاهده و رزرو</Link><Link href={'/clinics/'+clinic.slug+'#booking'} className="button secondary" aria-label={'درخواست تماس از '+clinic.name}><UiIcon name="phone" size={17}/>تماس</Link></div></div></article>)}</div>{!clinics.length&&<div className="care-empty"><UiIcon name="building" size={30}/><h3>کلینیک موردنظرتان را جست‌وجو کنید</h3><p>فهرست مجموعه‌ها و خدمات منتشرشده در بخش جست‌وجوی کلینیک در دسترس شماست.</p><Link className="button secondary" href="/clinics">رفتن به جست‌وجوی کلینیک</Link></div>}</section>
  <section className="reference-register-banner wrap" id="about"><div className="banner-art"><Image src="/design/clinic-building.png" alt="تصویر ساختمان کلینیک" width={400} height={267} unoptimized/></div><div><span className="care-section-kicker">برای پزشکان و تیم پذیرش</span><h2>مطب شما، منظم‌تر و در دسترس‌تر</h2><p>پروفایل مطب، برنامه نوبت‌ها و پرونده بیماران را در فضای کاری اختصاصی مدیریت کنید.</p><div className="banner-actions"><Link className="button navy-button" href="/register"><UiIcon name="plus" size={18}/>شروع ثبت مطب</Link><Link className="care-text-link" href="/login">ورود به فضای کاری<UiIcon name="arrow" size={17}/></Link></div></div></section>
 </div>;
}
