import "server-only";
export async function deliverOtp(phone: string, code: string): Promise<boolean> {
 const endpoint=process.env.N8N_SMS_WEBHOOK_URL,secret=process.env.N8N_SMS_WEBHOOK_SECRET;
 if (!endpoint||!secret) return false;
 try {
  const url=new URL(endpoint);
  const local=process.env.NODE_ENV!=="production" && url.protocol==="http:" && ["localhost","127.0.0.1","::1"].includes(url.hostname);
  if(url.protocol!=="https:"&&!local) return false;
  const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+secret},body:JSON.stringify({event:"patient_phone_otp",phone,code,expiresInSeconds:300}),cache:"no-store",signal:AbortSignal.timeout(5000)});
  return response.ok;
 }catch{return false;}
}

export async function deliverPatientPasswordResetSms(phone: string, code: string): Promise<boolean> {
 const endpoint=process.env.N8N_SMS_WEBHOOK_URL,secret=process.env.N8N_SMS_WEBHOOK_SECRET;
 if (!endpoint||!secret||!/^\+?[0-9 ()-]{7,40}$/.test(phone)||!/^\d{6}$/.test(code)) return false;
 try {
  const url=new URL(endpoint);
  const local=process.env.NODE_ENV!=="production"&&url.protocol==="http:"&&["localhost","127.0.0.1","::1"].includes(url.hostname);
  if(url.protocol!=="https:"&&!local)return false;
  const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+secret},body:JSON.stringify({event:"patient_password_reset",phone,code,expiresInSeconds:600}),cache:"no-store",signal:AbortSignal.timeout(5000)});
  return response.ok;
 }catch{return false;}
}
