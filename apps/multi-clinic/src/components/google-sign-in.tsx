"use client";
import {useEffect,useState} from "react";
import Image from 'next/image';
type Role='doctor'|'receptionist'|'patient';
const labels:Record<Role,string>={doctor:'دکتر',receptionist:'منشی',patient:'بیمار'};
export function GoogleSignIn({roles,label='ادامه با گوگل'}:{roles:Role[];label?:string}){
 const [role,setRole]=useState<Role>(roles[0]),[enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{const controller=new AbortController();fetch('/api/google/status',{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():{enabled:false}).then(data=>{if(!controller.signal.aborted)setEnabled(data.enabled===true)}).catch(()=>{});return()=>controller.abort()},[]);
 async function start(){setBusy(true);setMessage('');try{const response=await fetch('/api/google/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role})});if(!response.ok)throw new Error();const data=await response.json(),url=new URL(data.url);if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth')throw new Error();window.location.assign(url.href)}catch{setMessage('شروع ورود گوگل انجام نشد؛ دوباره تلاش کنید.');setBusy(false)}}
 return <section className="google-sign-in" aria-label="ورود گوگل">{roles.length>1&&<label>نوع حساب<select value={role} onChange={e=>setRole(e.target.value as Role)} disabled={busy}>{roles.map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label>}<button type="button" className="button google-button" disabled={!enabled||busy} onClick={()=>void start()}><Image src="/brand/google-g.png" alt="" aria-hidden="true" width={20} height={20} unoptimized className="google-mark"/>{busy?'در حال انتقال به گوگل…':label}</button><small>{enabled?'ورود سریع با گوگل؛ شماره و مشخصات را هنگام رزرو یا ثبت مطب تکمیل می‌کنید.':'ورود گوگل پس از تنظیم اتصال Google Cloud فعال می‌شود.'}</small>{message&&<p role="alert">{message}</p>}</section>;
}
