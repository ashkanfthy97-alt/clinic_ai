import test from 'node:test';
import assert from 'node:assert/strict';
import {documentPolicy} from '../src/lib/security-policy.ts';
import {proxy} from '../src/proxy.ts';
import {NextRequest} from 'next/server';
test('document script policy requires fresh nonce, rejects injected nonce, and does not allow eval in production',()=>{
 const first=proxy(new NextRequest('http://public.localhost:3100/register',{headers:{host:'public.localhost:3100','x-nonce':'attacker'}}));
 const second=proxy(new NextRequest('http://public.localhost:3100/',{headers:{host:'public.localhost:3100'}}));
 // Register redirects to the clinic host; actual document responses carry the nonce.
 assert.equal(first.status,307);const csp=second.headers.get('content-security-policy');assert.match(csp,/nonce-/);assert.match(csp,/script-src-attr 'none'/);assert.equal(second.headers.get('cache-control'),'private, no-store');
 const third=proxy(new NextRequest('http://public.localhost:3100/',{headers:{host:'public.localhost:3100','x-nonce':'attacker'}}));assert.notEqual(csp,third.headers.get('content-security-policy'));assert.ok(!third.headers.get('content-security-policy').includes('attacker'));
 const prod=documentPolicy(Buffer.from('random-server-nonce-at-least-128-bits').toString('base64'),false);assert.ok(!prod.includes('unsafe-eval'));assert.ok(!/script-src[^;]*unsafe-inline/.test(prod));assert.match(prod,/upgrade-insecure-requests/);
});
