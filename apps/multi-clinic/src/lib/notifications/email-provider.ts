import "server-only";
export interface EmailProvider {
  readonly configured: boolean;
  sendPasswordRecovery(email: string, token: string): Promise<void>;
}
export function createEmailProvider(env: Record<string,string|undefined> = process.env, transport: typeof fetch = fetch): EmailProvider {
  const key=env.RESEND_API_KEY, from=env.EMAIL_FROM;
  const configured=env.EMAIL_PROVIDER==='resend' && Boolean(key && from && !/[\r\n]/.test(from));
  return {
    configured,
    async sendPasswordRecovery(email,token) {
      if(!configured || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Email unavailable');
      const response=await transport('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({from,to:[email],subject:'بازیابی گذرواژه Clinic AI',text:`کد خصوصی بازیابی گذرواژه شما:\n\n${token}\n\nاین کد تا ۳۰ دقیقه معتبر است و فقط یک بار استفاده می‌شود. در صفحهٔ «ثبت گذرواژهٔ جدید» سایت وارد کنید. اگر این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.`}),
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      });
      if(!response.ok) throw new Error('Email delivery failed');
    },
  };
}
export const emailProvider=createEmailProvider();
