import "server-only";
import {randomUUID} from 'node:crypto';
import {getSurfaceOrigin,getRequestSurface} from '@/lib/host-policy';
import {recoveryEmail} from './recovery-email';
export interface EmailProvider {
  readonly configured: boolean;
  sendPasswordRecovery(email: string, token: string, origin?:string): Promise<void>;
}
export function createEmailProvider(env: Record<string,string|undefined> = process.env, transport: typeof fetch = fetch): EmailProvider {
  const key=env.RESEND_API_KEY, from=env.EMAIL_FROM;
  const configured=env.EMAIL_PROVIDER==='resend' && Boolean(key && from && !/[\r\n]/.test(from));
  return {
    configured,
    async sendPasswordRecovery(email,token,origin=getSurfaceOrigin('clinic')) {
      if(!configured || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Email unavailable');
      const url=new URL(origin),surface=getRequestSurface(url.host);
      if(!surface||surface==='public'||!['http:','https:'].includes(url.protocol)||url.origin!==origin||(surface!=='legacy'&&origin!==getSurfaceOrigin(surface))||(process.env.NODE_ENV==='production'&&url.protocol!=='https:'))throw new Error('Invalid recovery origin');
      const content=recoveryEmail(token,origin);
      const response=await transport('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({from,to:[email],...content,headers:{'X-Entity-Ref-ID':randomUUID()}}),
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      });
      if(!response.ok) throw new Error('Email delivery failed');
    },
  };
}
export const emailProvider=createEmailProvider();
