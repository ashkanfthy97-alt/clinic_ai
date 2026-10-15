import "server-only";
export interface SmsProvider {
  readonly configured: boolean;
  sendOtp(mobile: string, code: string): Promise<void>;
}
const developmentOutbox = new Map<string, string>();
function isMockAllowed() {
  return process.env.PATIENT_OTP_PROVIDER === "mock" && process.env.NODE_ENV !== "production";
}
export const smsProvider: SmsProvider = {
  get configured() { return isMockAllowed() || (process.env.PATIENT_OTP_PROVIDER === "kavenegar" && /^[A-Za-z0-9]{20,256}$/.test(process.env.KAVENEGAR_API_KEY??"") && /^[A-Za-z0-9_-]{1,100}$/.test(process.env.KAVENEGAR_OTP_TEMPLATE??"")); },
  async sendOtp(mobile, code) {
    if (isMockAllowed()) { developmentOutbox.set(mobile, code); return; }
    if (!this.configured || process.env.PATIENT_OTP_PROVIDER !== "kavenegar" || !/^\+989\d{9}$/.test(mobile) || !/^\d{6}$/.test(code)) throw new Error("SMS unavailable");
    try {
      const response = await fetch(`https://api.kavenegar.com/v1/${process.env.KAVENEGAR_API_KEY}/verify/lookup.json`, { method: "POST", headers: {"Content-Type":"application/x-www-form-urlencoded"}, body: new URLSearchParams({receptor:mobile.slice(1),token:code,template:process.env.KAVENEGAR_OTP_TEMPLATE!,type:"sms"}), cache:"no-store", redirect:"error", signal:AbortSignal.timeout(8000) });
      if (!response.ok || Number(response.headers.get("content-length")??0)>16000) throw new Error();
      const reader=response.body?.getReader();if(!reader)throw new Error();let raw='',bytes=0;const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>16000){await reader.cancel();throw new Error();}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();const data=JSON.parse(raw);
      if(data?.return?.status!==200||!Array.isArray(data.entries)||!data.entries.length)throw new Error();
    } catch { throw new Error("SMS unavailable"); }
  },
};
export function readDevelopmentOtp(mobile: string): string {
  if (!isMockAllowed()) throw new Error("Development OTP unavailable");
  const code = developmentOutbox.get(mobile);
  if (!code) throw new Error("Development OTP unavailable");
  return code;
}
