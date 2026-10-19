import "server-only";
import {randomUUID} from 'node:crypto';
import {getSurfaceOrigin,getRequestSurface} from '@/lib/host-policy';
import {recoveryEmail} from './recovery-email';
export interface EmailProvider {
  readonly configured: boolean;
  sendPasswordRecovery(email: string, token: string, origin?:string): Promise<void>;
}
type DeliveryDiagnostic={event:'email.delivery_failed';provider:'resend';operation:'password_recovery';code:'authorization_failed'|'request_rejected'|'rate_limited'|'provider_unavailable'|'transport_failed';status?:number};
export function createEmailProvider(env: Record<string,string|undefined> = process.env, transport: typeof fetch = fetch, report:(event:DeliveryDiagnostic)=>void=event=>console.error(JSON.stringify(event))): EmailProvider {
  const key=env.RESEND_API_KEY, from=env.EMAIL_FROM;
  const configured=env.EMAIL_PROVIDER==='resend' && Boolean(key && from && !/[\r\n]/.test(from));
  return {
    configured,
    async sendPasswordRecovery(email,token,origin=getSurfaceOrigin('clinic')) {
      if(!configured || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Email unavailable');
      const url=new URL(origin),surface=getRequestSurface(url.host);
      if(!surface||surface==='public'||!['http:','https:'].includes(url.protocol)||url.origin!==origin||(surface!=='legacy'&&origin!==getSurfaceOrigin(surface))||(process.env.NODE_ENV==='production'&&url.protocol!=='https:'))throw new Error('Invalid recovery origin');
      const content=recoveryEmail(token,origin);
      let response:Response;
      try { response=await transport('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({from,to:[email],...content,headers:{'X-Entity-Ref-ID':randomUUID()}}),
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      }); } catch {
        // Never include transport exceptions: they can contain credentials or payloads.
        report({event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code:'transport_failed'});
        throw new Error('Email delivery failed');
      }
      if(!response.ok) {
        const status=response.status;
        // Do not parse/log the provider body, recipient, token or authorization header.
        const code=status===401||status===403?'authorization_failed':status===429?'rate_limited':status>=500?'provider_unavailable':'request_rejected';
        report({event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code,status});
        throw new Error('Email delivery failed');
      }
    },
  };
}
export const emailProvider=createEmailProvider();
