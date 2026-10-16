"use client";
import {useState,useId,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {PasswordInput} from "./password-input";

export function LoginForm({manager}:{manager:boolean}){
 const id=useId(),router=useRouter();
 const [needsMfa,setNeedsMfa]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;
  const values=new FormData(event.currentTarget);
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:values.get('email'),password:values.get('password'),...(needsMfa?{code:values.get('code')}: {})})});
   const result=await response.json();
   if(response.ok){router.replace(manager?'/workspace/platform':'/workspace');router.refresh();return;}
   if(result.errorCode==='MFA_REQUIRED'||result.errorCode==='MFA_INVALID'){
    setNeedsMfa(true);
    setMessage(result.errorCode==='MFA_REQUIRED'?'ایمیل و رمز درست است. اکنون کد رمزساز همین حساب یا یکی از کدهای بازیابی همین محیط را وارد کنید.':'کد معتبر نیست، قبلاً مصرف شده یا از محیط دیگری است. کد تازهٔ رمزساز یا یک کد بازیابی استفاده‌نشدهٔ همین حساب را وارد کنید.');
   }else setMessage(response.status===429?'تعداد تلاش‌ها زیاد است؛ ۱۵ دقیقه بعد دوباره تلاش کنید.':response.status===503?'سرویس ورود در دسترس نیست؛ بعداً دوباره تلاش کنید.':'ورود انجام نشد. ایمیل، رمز و نشانی صفحهٔ ورود را بررسی کنید.');
  }catch{setMessage('ارتباط برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.')}
  finally{setBusy(false)}
 }
 return <form className="api-form" onSubmit={submit} aria-busy={busy} onChange={event=>{if((event.target as HTMLInputElement).name!=='code'){setNeedsMfa(false);setMessage('')}}}>
  <div className="form-field"><label htmlFor={id+'-email'}>ایمیل *</label><input id={id+'-email'} name="email" type="email" dir="ltr" autoComplete="username" maxLength={254} required disabled={busy}/></div>
  <div className="form-field"><label htmlFor={id+'-password'}>گذرواژه *</label><PasswordInput id={id+'-password'} name="password" autoComplete="current-password" maxLength={128} required disabled={busy}/></div>
  {needsMfa&&<section className="login-mfa-step" aria-label="تأیید دومرحله‌ای"><label htmlFor={id+'-code'}>کد رمزساز یا کد بازیابی همین حساب *</label><input id={id+'-code'} name="code" dir="ltr" autoComplete="one-time-code" maxLength={64} required disabled={busy}/><p>کد شش‌رقمی از برنامهٔ رمزساز می‌آید، پیامکی نیست. کد بازیابی ۳۲ نویسه دارد و فقط یک بار در همان پایگاه داده معتبر است.</p></section>}
  <p className="form-message" role="status" aria-live="polite">{message}</p>
  <button type="submit" className="button" disabled={busy}>{busy?'در حال بررسی…':needsMfa?'تأیید کد و ورود':'ورود'}</button>
 </form>;
}
