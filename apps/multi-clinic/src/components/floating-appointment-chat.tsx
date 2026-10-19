'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AppointmentChat, DoctorMascot } from './public-appointment-assistant';
import type { PublicAppointmentOption } from '@/lib/public-assistant/match';
import { UiIcon } from './ui-icon';
import { getSurfaceOrigin } from '@/lib/host-policy';
import styles from './public-appointment-assistant.module.css';
const openEvent='clinicai:open-appointment-chat';
export function AppointmentChatTrigger() {
 return <Link className='care-assistant-card' href={getSurfaceOrigin('public')+'/appointment-assistant'} onClick={event=>{event.preventDefault();window.dispatchEvent(new Event(openEvent));}}><span className='care-assistant-icon'><Image src='/brand/gemini-icon.svg' alt='' width={24} height={24} unoptimized/></span><div><b>برای پیدا کردن وقت کمک می‌خواهید؟</b><small>با دستیار متنی یا صوتی شروع کنید</small></div><UiIcon name='arrow' size={19}/></Link>;
}
export function FloatingAppointmentChat() {
 const path=usePathname(),id=useId(),[open,setOpen]=useState(false),[options,setOptions]=useState<PublicAppointmentOption[]|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
 const launcher=useRef<HTMLButtonElement>(null),close=useRef<HTMLButtonElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 useEffect(()=>{const show=()=>{returnFocus.current=document.activeElement as HTMLElement;setOpen(true);};window.addEventListener(openEvent,show);return()=>window.removeEventListener(openEvent,show);},[]);
 useEffect(()=>{if(!open)return;const controller=new AbortController();fetch('/api/public/appointment-options',{cache:'no-store',signal:controller.signal}).then(async response=>{if(!response.ok)throw Error();const body=await response.json();if(!Array.isArray(body.options))throw Error();if(!controller.signal.aborted){setOptions(body.options);setError(false);}}).catch(()=>{if(!controller.signal.aborted)setError(true);});return()=>controller.abort();},[open,attempt]);
 useEffect(()=>{if(!open)return;close.current?.focus();const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);requestAnimationFrame(()=>{const target=returnFocus.current;((target?.isConnected?target:null)??launcher.current)?.focus();});}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[open]);
 if(path==='/appointment-assistant'||path.startsWith('/patient/clinics/'))return null;
 function hide(){setOpen(false);requestAnimationFrame(()=>{const target=returnFocus.current;((target?.isConnected?target:null)??launcher.current)?.focus();});}
 return <div className={styles.widget} dir='rtl'>{!open&&<button ref={launcher} type='button' className={styles.launcher} aria-expanded={open} aria-controls={id} aria-label='باز کردن گفت‌وگو با دستیار نوبت' onClick={()=>{returnFocus.current=launcher.current;setOpen(true);}}><DoctorMascot/><span><b>سلام! نوبت می‌خواهید؟</b><small>دستیار نوبت، کنار شماست</small></span></button>}{open&&<aside id={id} className={styles.panel} role='dialog' aria-modal='false' aria-label='گفت‌وگو با دستیار نوبت'><header className={styles.panelHeader}><DoctorMascot/><div><h2>دستیار نوبت Clinic AI</h2><p>سلام! با هم وقت مناسب پیدا کنیم</p></div><button ref={close} onClick={hide} type='button' aria-label='بستن گفت‌وگو'>×</button></header><div className={styles.panelBody}>{error?<div className={styles.loading} role='alert'>دریافت فهرست مطب‌ها ممکن نشد.<br/><button className='button secondary' type='button' onClick={()=>{setError(false);setAttempt(value=>value+1);}}>تلاش دوباره</button></div>:options?<AppointmentChat options={options}/>:<p className={styles.loading} role='status'>در حال دریافت مطب‌ها و پزشکان…</p>}</div><Link className={styles.panelFooter} href={getSurfaceOrigin('public')+'/appointment-assistant'}>باز کردن گفت‌وگو در صفحهٔ کامل ←</Link></aside>}</div>;
}
