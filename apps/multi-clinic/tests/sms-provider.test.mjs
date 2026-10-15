import test from 'node:test';
import assert from 'node:assert/strict';
test('SMS provider fails closed in production and sends only bounded template OTP requests',async()=>{
 const saved={...process.env},original=global.fetch;
 try{
  process.env.NODE_ENV='production';process.env.PATIENT_OTP_PROVIDER='mock';const {smsProvider}=await import('../src/lib/notifications/sms-provider.ts');assert.equal(smsProvider.configured,false);await assert.rejects(()=>smsProvider.sendOtp('+989121111111','123456'));
  process.env.PATIENT_OTP_PROVIDER='kavenegar';process.env.KAVENEGAR_API_KEY='a'.repeat(32);process.env.KAVENEGAR_OTP_TEMPLATE='clinicai-login';let calls=0;
  global.fetch=async(url,init)=>{calls++;assert.equal(new URL(url).origin,'https://api.kavenegar.com');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');assert.equal(init.method,'POST');assert.equal(init.body.get('token'),'123456');assert.equal(init.body.get('receptor'),'989121111111');assert.equal(init.body.get('type'),'sms');return Response.json({return:{status:200},entries:[{messageid:1}]});};
  assert.equal(smsProvider.configured,true);await smsProvider.sendOtp('+989121111111','123456');assert.equal(calls,1);
  await assert.rejects(()=>smsProvider.sendOtp('https://attacker.test','123456'));assert.equal(calls,1);
  global.fetch=async()=>Response.json({return:{status:400},entries:[]});await assert.rejects(()=>smsProvider.sendOtp('+989121111111','123456'),e=>e.message==='SMS unavailable');
 }finally{global.fetch=original;for(const key of ['NODE_ENV','PATIENT_OTP_PROVIDER','KAVENEGAR_API_KEY','KAVENEGAR_OTP_TEMPLATE']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}}
});
