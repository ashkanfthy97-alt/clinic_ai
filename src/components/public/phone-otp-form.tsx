"use client";
import {useState,useTransition} from "react";
import {Button} from "@/components/ui/button";
import {publicCopy as c} from "@/lib/i18n";
import {requestPublicCode,verifyPublicCode} from "@/app/actions/public-booking";
import type {LocalBookingDemoOtp} from "@/lib/booking/demo-otp";
export function PhoneOtpForm({purpose,clinicSlug="meshgin-clinic",onVerified,demoOtp}:{purpose:"booking"|"portal";clinicSlug?:string;onVerified?:()=>void;demoOtp?:LocalBookingDemoOtp}) {
 const [phone,setPhone]=useState(""),[code,setCode]=useState(""),[challenge,setChallenge]=useState("");
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[cooldown,setCooldown]=useState(0);
 const [pending,start]=useTransition();
 const send=()=>start(async()=>{
  setError("");setNotice("");
  const result=await requestPublicCode(phone,purpose,clinicSlug);
  if(!result.ok){setError(result.error??c.failed);return;}
  setChallenge(result.challengeId!);setCode("");setNotice(c.codeSent);setCooldown(Date.now()+60000);
 });
 const verify=()=>start(async()=>{
  setError("");
  const result=await verifyPublicCode(challenge,code);
  if(!result.ok){setError(result.error??c.failed);return;}
  setNotice(c.verified);onVerified?.();
 });
 return <div className="space-y-5">
  {purpose==="booking"&&demoOtp?<p className="rounded-field bg-primary-tint p-3 text-sm leading-6 text-primary" role="note">حالت پیش‌نمایش محلی: شمارهٔ ساختگی <bdi dir="ltr">{demoOtp.phone}</bdi> و کد آزمایشی <bdi dir="ltr">{demoOtp.code}</bdi></p>:null}
  <label className="block text-sm font-medium">{c.phone}<input type="tel" autoComplete="tel" inputMode="tel" maxLength={40} value={phone} onChange={e=>{setPhone(e.target.value);setChallenge("");setNotice("");setError("");}} placeholder={c.phonePlaceholder} dir="ltr" className="mt-2 min-h-12 w-full rounded-field border border-hairline bg-surface px-4 text-base" disabled={pending}/></label>
  {challenge?<><label className="block text-sm font-medium">{c.code}<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(e.target.value)} dir="ltr" className="mt-2 min-h-12 w-full rounded-field border border-hairline bg-surface px-4 text-center text-xl tracking-[.35em]" disabled={pending}/></label><Button type="button" className="w-full" disabled={pending||code.length!==6} onClick={verify}>{pending?c.loading:c.verifyCode}</Button><Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={()=>{if(Date.now()<cooldown)setError(c.cooldown);else send();}}>{c.resend}</Button></>:<Button type="button" className="w-full" disabled={pending||!phone.trim()} onClick={send}>{pending?c.loading:c.sendCode}</Button>}
  {error?<p role="alert" className="rounded-field bg-danger-tint p-3 text-sm text-danger">{error}</p>:null}
  {notice?<p role="status" className="text-sm leading-7 text-primary">{notice}</p>:null}
 </div>;
}
