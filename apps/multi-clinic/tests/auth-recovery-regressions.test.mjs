import test from 'node:test';
import assert from 'node:assert/strict';
import {testDatabase} from './helpers.mjs';

test('accounts without clinic membership and admins can recover without bypassing MFA',async()=>{
 const d=await testDatabase();
 try {
  const m=await import('../src/lib/auth/password-recovery.ts');
  for(const role of ['member','platform_admin']) {
   const email=role+'@test.local';
   await d.query('insert into users(email,display_name,platform_role,password_hash) values($1,$1,$2,\'old\')',[email,role]);
   let token;
   await m.requestPasswordRecovery(email,{configured:true,async sendPasswordRecovery(_email,value){token=value}});
   assert.ok(token,'must deliver recovery before a clinic is registered, and for administrator');
   assert.equal(await m.completePasswordRecovery(token,'new-password-12345'),true);
  }
 }finally{await d.close()}
});

test('configured email adapter delivers recovery code, rejects delivery errors and stays disabled without secrets',async()=>{
 const {createEmailProvider}=await import('../src/lib/notifications/email-provider.ts');
 assert.equal(createEmailProvider({}).configured,false);
 let sent;
 const adapter=createEmailProvider({EMAIL_PROVIDER:'resend',RESEND_API_KEY:'private-test-key',EMAIL_FROM:'Clinic AI <auth@example.com>'},async(url,options)=>{sent={url,options};return new Response('{}',{status:200})});
 assert.equal(adapter.configured,true);
 await adapter.sendPasswordRecovery('person@example.com','A'.repeat(43));
 assert.equal(sent.url,'https://api.resend.com/emails');
 assert.ok(JSON.parse(sent.options.body).text.includes('A'.repeat(43)));
 const failure=createEmailProvider({EMAIL_PROVIDER:'resend',RESEND_API_KEY:'private-test-key',EMAIL_FROM:'auth@example.com'},async()=>new Response('{}',{status:403}));
 await assert.rejects(()=>failure.sendPasswordRecovery('person@example.com','A'.repeat(43)));
});
