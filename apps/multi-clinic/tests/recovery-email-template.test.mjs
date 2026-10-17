import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryFragmentToken} from '../src/lib/auth/recovery-fragment.ts';

test('fragment recovery accepts only the exact opaque token',()=>{
 assert.equal(recoveryFragmentToken('#token='+'A'.repeat(43)),'A'.repeat(43));
 for(const fragment of ['#token=abc','#token=<script>','', '#token='+'A'.repeat(44)])assert.equal(recoveryFragmentToken(fragment),null);
});

test('recovery email is RTL, readable without images, multipart and uses a private fragment on the correct host',async()=>{
 const {createEmailProvider}=await import('../src/lib/notifications/email-provider.ts');
 let body;
 const provider=createEmailProvider({EMAIL_PROVIDER:'resend',RESEND_API_KEY:'test',EMAIL_FROM:'Clinic AI <auth@example.com>'},async(_url,options)=>{body=JSON.parse(options.body);return new Response('{}')});
 await provider.sendPasswordRecovery('admin@example.com','A'.repeat(43),'http://manager.localhost:3100');
 assert.ok(body.html?.includes('dir="rtl"'));
 assert.ok(body.html.includes('انتخاب گذرواژهٔ جدید'));
 assert.ok(body.html.includes('http://manager.localhost:3100/password-reset#token='));
 assert.ok(!body.html.includes('?token='));
 assert.ok(body.text.includes('http://manager.localhost:3100/password-reset#token='));
 assert.ok(body.text.includes('A'.repeat(43)));
 assert.ok(!body.html.includes('<script'));
 assert.ok(body.headers['X-Entity-Ref-ID']);
 for(const origin of ['https://evil.example','http://public.localhost:3100','ftp://manager.localhost:3100'])await assert.rejects(()=>provider.sendPasswordRecovery('admin@example.com','A'.repeat(43),origin));
});
