'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { matchAppointmentOptions, type PublicAppointmentOption } from '@/lib/public-assistant/match';
import styles from './public-appointment-assistant.module.css';
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{transcript: string}>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start(): void; abort(): void };
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const formatTime = (value: string) => new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(new Date(value));
export default function PublicAppointmentAssistant({options}:{options:PublicAppointmentOption[]}) {
 const [query,setQuery]=useState(''), [selected,setSelected]=useState(''), [date,setDate]=useState(today), [slots,setSlots]=useState<string[]>([]), [message,setMessage]=useState(''), [busy,setBusy]=useState(false), [listening,setListening]=useState(false);
 const recognition=useRef<Recognition|null>(null), version=useRef(0);
 const matches=matchAppointmentOptions(options,query), item=options[Number(selected)];
 useEffect(()=>()=>{recognition.current?.abort();window.speechSynthesis?.cancel();},[]);
 function reset(){window.speechSynthesis?.cancel();version.current++;setSlots([]);setMessage('');setBusy(false);}
 function listen(){
  const Speech=(window as SpeechWindow).SpeechRecognition??(window as SpeechWindow).webkitSpeechRecognition;
  if(!Speech){setMessage('گفتار در این مرورگر پشتیبانی نمی‌شود؛ نام مطب یا پزشک را تایپ کنید.');return;}
  recognition.current?.abort();const current=new Speech();recognition.current=current;current.lang='fa-IR';current.continuous=false;current.interimResults=false;
  current.onresult=event=>{setQuery(event.results[0]?.[0]?.transcript??'');setSelected('');reset();};
  current.onerror=()=>{setMessage('دسترسی میکروفن یا تشخیص گفتار ممکن نشد؛ از متن استفاده کنید.');setListening(false);};current.onend=()=>setListening(false);
  try{current.start();setListening(true);}catch{setMessage('میکروفن در دسترس نیست.');}
 }
 async function lookup(){
  if(!item||selected===''||!date)return;
  const requestVersion=++version.current;setBusy(true);setSlots([]);setMessage('');
  try{const params=new URLSearchParams({branchId:item.branchId,practitionerId:item.practitionerId,serviceId:item.serviceId,date});const response=await fetch('/api/public/availability?'+params,{cache:'no-store'});if(!response.ok)throw Error();const data=await response.json();if(version.current!==requestVersion)return;
   const starts=(Array.isArray(data.slots)?data.slots:[]).map((slot:{start:string})=>slot.start).filter((start:string)=>Number.isFinite(Date.parse(start))&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(start))===date);
   setSlots(starts);setMessage(starts.length?'زمان‌های آزاد از برنامهٔ واقعی مطب دریافت شدند.':'برای این پزشک و خدمت در روز انتخاب‌شده زمان آزادی پیدا نشد. تاریخ دیگری انتخاب کنید.');
  }catch{if(version.current===requestVersion)setMessage('دریافت ظرفیت ممکن نشد؛ دوباره تلاش کنید.');}finally{if(version.current===requestVersion)setBusy(false);}
 }
 return <section className={styles.page}><Link href='/'>← صفحهٔ اصلی</Link><header><span>دستیار نوبت · استعلام بدون ورود</span><h1>وقت مناسب خودتان را پیدا کنید</h1><p>نام پزشک، مطب یا خدمت را بنویسید یا بگویید؛ سپس نتیجه و تاریخ را انتخاب کنید. این دستیار جست‌وجوی محدود است و توصیهٔ پزشکی ارائه نمی‌کند.</p></header>
 <div className={styles.card}><label htmlFor='appointment-query'>جست‌وجوی مطب، پزشک یا خدمت</label><div className={styles.row}><input id='appointment-query' value={query} maxLength={200} placeholder='مثلاً دندان‌پزشکی یا نام پزشک' onChange={event=>{setQuery(event.target.value);setSelected('');reset();}}/><button type='button' className='button secondary' onClick={listening?()=>recognition.current?.abort():listen}>{listening?'توقف میکروفن':'🎙 جست‌وجوی گفتاری'}</button></div><p className={styles.hint}>میکروفن فقط با انتخاب شما فعال می‌شود. تشخیص گفتار ممکن است توسط سرویس مرورگر پردازش شود؛ اطلاعات پزشکی یا خصوصی نگویید. متن همیشه قابل استفاده است.</p>
 <label htmlFor='appointment-combination'>انتخاب دقیق مطب، پزشک و خدمت</label><select id='appointment-combination' value={selected} onChange={event=>{setSelected(event.target.value);reset();}}><option value=''>یک نتیجه را انتخاب کنید</option>{matches.map(option=><option key={[option.branchId,option.practitionerId,option.serviceId].join(':')} value={options.indexOf(option)}>{option.clinicName} · {option.branchName} · {option.practitionerName} · {option.serviceName}</option>)}</select>{!matches.length&&<p>نتیجهٔ قابل رزروی پیدا نشد؛ جست‌وجو را کوتاه‌تر کنید یا <Link href='/clinics'>کلینیک‌ها را ببینید</Link>.</p>}
 <label htmlFor='appointment-date'>تاریخ میلادی · زمان‌ها به وقت تهران</label><input id='appointment-date' type='date' min={today()} value={date} onChange={event=>{setDate(event.target.value);reset();}}/><button className='button' disabled={busy||selected===''||!date} onClick={lookup}>{busy?'در حال بررسی ظرفیت…':'نمایش وقت‌های آزاد'}</button><p role='status'>{message}</p>{slots.length>0&&<button type='button' className='button secondary' onClick={()=>{if(!('speechSynthesis' in window)){setMessage('خواندن صوتی در این مرورگر پشتیبانی نمی‌شود.');return;}window.speechSynthesis.cancel();const speech=new SpeechSynthesisUtterance('زمان‌های آزاد: '+slots.slice(0,8).map(formatTime).join('، '));speech.lang='fa-IR';window.speechSynthesis.speak(speech);}}>پخش صوتی وقت‌های آزاد</button>}
 {slots.length>0&&item&&<div className={styles.slots}>{slots.map(start=><Link className='button secondary' key={start} href={'/clinics/'+item.slug+'?'+new URLSearchParams({branchId:item.branchId,practitionerId:item.practitionerId,serviceId:item.serviceId,date,start})+'#booking'}>{formatTime(start)} · ادامهٔ رزرو</Link>)}</div>}
 <p className={styles.hint}>نمایش زمان، ظرفیت را نگه نمی‌دارد. ثبت نهایی فقط در فرم رزرو، پس از ورود، تأیید شماره، انتخاب بیمه و تأیید صریح شما انجام می‌شود.</p></div></section>;
}
