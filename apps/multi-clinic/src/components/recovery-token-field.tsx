"use client";
import {useEffect,useId,useRef} from 'react';
import {recoveryFragmentToken} from '@/lib/auth/recovery-fragment';
export function RecoveryTokenField(){
 const id=useId(),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const token=recoveryFragmentToken(window.location.hash);
  if(token&&input.current){input.current.value=token;window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);}
 },[]);
 return <div className="form-field"><label htmlFor={id}>کد خصوصی بازیابی *</label><input ref={input} id={id} name="token" dir="ltr" required minLength={43} maxLength={43} pattern="[A-Za-z0-9_-]{43}" autoComplete="off" spellCheck={false}/><small>با بازکردن دکمهٔ داخل ایمیل، این کادر خودکار تکمیل می‌شود.</small></div>;
}
