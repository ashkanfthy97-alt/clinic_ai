"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
export function ApplicationMediaUploader({ items }: {items:Array<{id:string;alt:string}>}) {
 const router=useRouter();const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 async function remove(mediaId:string){
  if(pending)return;setPending(true);setMessage("");
  try{const response=await fetch("/api/doctor/clinic-application/media",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"delete",mediaId})});if(!response.ok)throw new Error();setMessage("تصویر حذف شد.");router.refresh();}catch{setMessage("حذف تصویر انجام نشد.");}finally{setPending(false);}
 }
 async function upload(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending)return;const form=event.currentTarget,data=new FormData(form),file=data.get("file"),alt=data.get("alt");
  if(!(file instanceof File)||!file.size||file.size>5*1024*1024||typeof alt!=="string"||!alt.trim()){setMessage("تصویر معتبر تا ۵ مگابایت و توضیح تصویر را انتخاب کنید.");return;}
  setPending(true);setMessage("");
  try{const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error());reader.readAsDataURL(file);});
   const response=await fetch("/api/doctor/clinic-application/media",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({base64,contentType:file.type,alt})});
   if(!response.ok)throw new Error();form.reset();setMessage("تصویر ذخیره شد؛ انتشار آن پس از بررسی انجام می‌شود.");router.refresh();
  }catch{setMessage("تصویر ذخیره نشد. نوع، اندازه و دسترسی را بررسی کنید.");}finally{setPending(false);}
 }
 return <section><h2>تصاویر مطب</h2><p>حداکثر ۱۰ تصویر JPEG، PNG یا WebP؛ هر تصویر تا ۵ مگابایت. تصویرها تا بررسی عمومی نمی‌شوند.</p><div className="card-grid">{items.map(item=><figure key={item.id}><Image src={`/api/doctor/clinic-application/media/${item.id}`} width={240} height={160} alt={item.alt} unoptimized /><figcaption>{item.alt}</figcaption><button type="button" className="button" disabled={pending} onClick={()=>remove(item.id)}>حذف تصویر</button></figure>)}</div><form className="api-form" onSubmit={upload}><label>انتخاب تصویر<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required disabled={pending}/></label><label>توضیح تصویر<input name="alt" maxLength={300} required disabled={pending}/></label><button className="button" disabled={pending||items.length>=10}>بارگذاری تصویر</button><p role="status">{message}</p></form></section>;
}
