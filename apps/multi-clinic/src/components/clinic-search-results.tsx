"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { UiIcon } from "./ui-icon";
import type { PublicClinicSearchResult } from "@/lib/tenancy/public";
import styles from "./supplementary-design.module.css";
type Result = PublicClinicSearchResult & { image: { src: string; alt: string } | null };
export function ClinicSearchResults({ clinics }: { clinics: Result[] }) {
 const [city,setCity]=useState(""),[specialty,setSpecialty]=useState("");
 const filtered=clinics.filter(clinic=>(!city||clinic.city===city)&&(!specialty||clinic.treatmentCategory===specialty));
 return <><div className={styles.panel}><div className={styles.filters}><label>شهر<select value={city} onChange={event=>setCity(event.target.value)}><option value="">همه شهرها</option>{[...new Set(clinics.map(item=>item.city))].map(value=><option key={value}>{value}</option>)}</select></label><label>تخصص<select value={specialty} onChange={event=>setSpecialty(event.target.value)}><option value="">تمامی تخصص‌ها</option>{[...new Set(clinics.map(item=>item.treatmentCategory))].map(value=><option key={value}>{value}</option>)}</select></label><button className="button secondary" onClick={()=>{setCity("");setSpecialty("");}}>پاک‌کردن فیلترها</button></div></div><p role="status">{filtered.length.toLocaleString("fa-IR")} شعبه مطابق جست‌وجوی شما</p>{filtered.map(clinic=><article className={styles.result} key={clinic.branchId}>{clinic.image?<Image className={styles.photo} src={clinic.image.src} alt={clinic.image.alt} width={380} height={276} unoptimized/>:<div className={`${styles.photo} ${styles.placeholder}`}><UiIcon name="building" size={44}/><span>تصویر کلینیک هنوز منتشر نشده</span></div>}<div><h2><Link href={`/clinics/${clinic.slug}`}>{clinic.name}</Link></h2><p>{clinic.branchName}</p><p><UiIcon name="pin" size={15}/> {clinic.city} · {clinic.address}</p>{clinic.buildingName&&<p>ساختمان پزشکان {clinic.buildingName}</p>}<div className={styles.tags}><span className={styles.tag}>{clinic.treatmentCategory}</span><span className={styles.tag}>پروفایل منتشرشده</span></div></div><div className={styles.actions}><Link className="button" href={`/clinics/${clinic.slug}`}>مشاهده و رزرو نوبت</Link><Link className="button secondary" href={`/clinics/${clinic.slug}#booking`}>درخواست تماس</Link></div></article>)}{!filtered.length&&<div className={`${styles.panel} ${styles.empty}`}>کلینیکی با این فیلترها یافت نشد. فیلترها را تغییر دهید.</div>}</>;
}
