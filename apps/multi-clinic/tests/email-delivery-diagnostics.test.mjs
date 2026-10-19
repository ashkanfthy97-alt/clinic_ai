import test from 'node:test';
import assert from 'node:assert/strict';

test('email delivery failures report only bounded operational metadata', async()=>{
 const {createEmailProvider}=await import('../src/lib/notifications/email-provider.ts');
 const env={EMAIL_PROVIDER:'resend',RESEND_API_KEY:'secret-key-not-for-logs',EMAIL_FROM:'Clinic AI <auth@example.com>'};
 const token='Z'.repeat(43),email='private-recipient@example.com';
 const events=[];
 for(const status of [401,422,429,503]) {
  const provider=createEmailProvider(env,async()=>new Response(JSON.stringify({message:`${email} ${token} ${env.RESEND_API_KEY}`}),{status}),event=>events.push(event));
  await assert.rejects(()=>provider.sendPasswordRecovery(email,token),/Email delivery failed/);
 }
 assert.deepEqual(events,[
  {event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code:'authorization_failed',status:401},
  {event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code:'request_rejected',status:422},
  {event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code:'rate_limited',status:429},
  {event:'email.delivery_failed',provider:'resend',operation:'password_recovery',code:'provider_unavailable',status:503},
 ]);
 const network=createEmailProvider(env,async()=>{throw new Error(`${email} ${token} ${env.RESEND_API_KEY}`)},event=>events.push(event));
 await assert.rejects(()=>network.sendPasswordRecovery(email,token),/Email delivery failed/);
 assert.equal(events.at(-1).code,'transport_failed');
 for(const secret of [email,token,env.RESEND_API_KEY])assert.ok(!JSON.stringify(events).includes(secret));
 const accepted=createEmailProvider(env,async()=>new Response('{}',{status:200}),event=>events.push(event));
 await accepted.sendPasswordRecovery(email,token);
 assert.equal(events.length,5,'provider acceptance must not log an unproven inbox delivery');
});
