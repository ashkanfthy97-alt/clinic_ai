"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {googleErrors} from "@/lib/auth/google-errors";
import {getSurfaceOrigin} from "@/lib/host-policy";
import {useRouter} from "next/navigation";
const googleCallbackMessages:Record<string,string>={
 flow_expired:'مهلت ورود تمام شده یا این درخواست قبلاً استفاده شده است. ورود را دوباره شروع کنید.',
 cancelled:'ورود با گوگل لغو شد. برای ادامه، ورود را دوباره شروع کنید.',
 provider_unavailable:'ارتباط با گوگل در دسترس نیست. کمی بعد دوباره تلاش کنید؛ اگر ادامه داشت با پشتیبانی تماس بگیرید.',
 identity_rejected:'اعتبار حساب گوگل تأیید نشد. ورود را دوباره شروع کنید.',
};
export function GoogleVerification({failed=false,failureCode,retryHref='/login'}:{failed?:boolean;failureCode?:string;retryHref?:'/login'|'/patient'}) {
 const router=useRouter();
 const [pending,setPending]=useState<{role:string;email:string;displayName:string}|null>(null);
 const [loading,setLoading]=useState(true),[consent,setConsent]=useState(false),[code,setCode]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{const controller=new AbortController();fetch('/api/google/status',{cache:'no-store',signal:controller.signal}).then(r=>r.json()).then(data=>{if(!controller.signal.aborted){setPending(data.pending);setLoading(false)}}).catch(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[]);
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy||!consent)return;setBusy(true);setMessage("");
  try {
   const response=await fetch('/api/google/finish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login',consentAccepted:'yes',code}),cache:'no-store'});
   const data=await response.json();if(!response.ok)throw new Error(typeof data.errorCode==='string'&&googleErrors[data.errorCode]?data.errorCode:'GOOGLE_LOGIN_FAILED');
   if(!['/patient','/workspace','/workspace/platform'].includes(data.redirect))throw new Error();router.replace(data.redirect);router.refresh();
  }catch(error){setMessage(error instanceof Error&&googleErrors[error.message]?error.message:'GOOGLE_LOGIN_FAILED');setBusy(false)}
 }
 if(loading)return <p role="status">در حال بررسی ورود…</p>;
 if(!pending||failed)return <section className="wrap page-section narrow"><h1>تکمیل ورود گوگل</h1><p role="alert">{googleCallbackMessages[failureCode??'']??'ورود گوگل انجام نشد یا منقضی شده است.'}</p><Link className="button secondary" href={retryHref}>شروع دوبارهٔ ورود</Link></section>;
 return <section className="wrap page-section narrow"><h1>به Clinic AI خوش آمدید</h1><p>{pending.displayName}، حساب گوگل شما تأیید شد.</p><p dir="ltr">{pending.email}</p><p>{pending.role==='platform_admin'?'برای ورود مدیر، کد رمزساز یا کد بازیابی فعال حساب را وارد کنید.':pending.role==='doctor'?'شماره تماس و مشخصات حرفه‌ای را هنگام درخواست ثبت مطب تکمیل می‌کنید.':pending.role==='receptionist'?'دسترسی به مطب با دعوت معتبر همان مطب فعال می‌شود.':'اکنون وارد داشبورد شوید؛ شماره همراه را هنگام رزرو نوبت تأیید می‌کنید.'}</p><form className="api-form" onSubmit={submit}>{pending.role==='platform_admin'&&<label>کد رمزساز یا کد بازیابی<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="one-time-code" maxLength={64} dir="ltr" required/></label>}<label className="consent-row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/>با ثبت اطلاعات حساب و <Link href="/privacy">حریم خصوصی</Link> موافقم.</label><button className="button" disabled={busy||!consent}>{busy?'در حال ورود…':'ورود به داشبورد'}</button>{message&&<div role="alert"><p>{googleErrors[message]}</p>{message==='GOOGLE_ADMIN_PASSWORD_REQUIRED'?<a className="button secondary" href={getSurfaceOrigin('manager')+'/login'}>ورود مدیر پلتفرم</a>:<><Link className="button secondary" href="/login">رفتن به ورود</Link> <Link href="/password-recovery">بازیابی گذرواژه</Link></>}</div>}</form></section>;
}
