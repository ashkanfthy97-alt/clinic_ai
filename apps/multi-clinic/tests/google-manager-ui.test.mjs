import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const harness = `const React=require('react'),Module=require('node:module'),load=Module._load;const state=[];let cursor=0,effect;const redirects=[];Module._load=function(id,...rest){return id==='next/navigation'?{useRouter:()=>({replace:value=>redirects.push(value),refresh(){}})}:load.call(this,id,...rest)};React.useState=initial=>{const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>state[i]=typeof value==='function'?value(state[i]):value]};React.useEffect=f=>effect=f;const find=(node,predicate)=>{if(!node)return null;if(Array.isArray(node)){for(const item of node){const found=find(item,predicate);if(found)return found;}return null;}if(typeof node!=='object')return null;if(predicate(node))return node;return find(node.props?.children,predicate)};const tick=()=>new Promise(resolve=>setImmediate(resolve));`;
function run(code) {
  return JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '-e', harness + code], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } }));
}

test('manager Google button keeps the Google brand image and starts only the administrator role', () => {
  const result = run(`const calls=[];global.fetch=async(url,options)=>{calls.push({url,body:options?.body});return Response.json(url.endsWith('/status')?{enabled:true}:{url:'https://accounts.google.com/o/oauth2/v2/auth?state=mock'})};const {GoogleSignIn}=require('./src/components/google-sign-in.tsx');global.window={location:{assign(){}}};const render=()=>{cursor=0;return GoogleSignIn({roles:['platform_admin'],label:'ورود با گوگل',intent:'login'})};(async()=>{render();effect();await tick();const view=render(),button=find(view,n=>n.type==='button');await button.props.onClick();console.log(JSON.stringify({className:button.props.className,disabled:button.props.disabled,image:find(view,n=>n.props?.src==='/brand/google-g.png')?.props.src,selector:!!find(view,n=>n.type==='select'),body:JSON.parse(calls.find(c=>c.url.endsWith('/start')).body)}))})().catch(e=>{console.error(e);process.exit(1)});`);
  assert.equal(result.className, 'button google-button');
  assert.equal(result.disabled, false);
  assert.equal(result.image, '/brand/google-g.png');
  assert.equal(result.selector, false);
  assert.deepEqual(result.body, { role: 'platform_admin', intent: 'login' });
});

test('manager Google completion renders required MFA input and submits the entered proof with consent', () => {
  const result = run(`const calls=[];global.fetch=async(url,options)=>{calls.push({url,body:options?.body});return Response.json(url.endsWith('/status')?{pending:{role:'platform_admin',email:'admin@test.local',displayName:'Admin'}}:{redirect:'/workspace/platform'})};const {GoogleVerification}=require('./src/components/google-verification.tsx');const render=()=>{cursor=0;return GoogleVerification({})};(async()=>{render();effect();await tick();let view=render();const input=find(view,n=>n.type==='input'&&n.props.autoComplete==='one-time-code');input.props.onChange({target:{value:'123456'}});find(view,n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});await find(render(),n=>n.type==='form').props.onSubmit({preventDefault(){}});console.log(JSON.stringify({required:input.props.required,maxLength:input.props.maxLength,body:JSON.parse(calls.find(c=>c.url.endsWith('/finish')).body),redirects}))})().catch(e=>{console.error(e);process.exit(1)});`);
  assert.equal(result.required, true);
  assert.equal(result.maxLength, 64);
  assert.deepEqual(result.body, { action: 'login', consentAccepted: 'yes', code: '123456' });
  assert.deepEqual(result.redirects, ['/workspace/platform']);
});

test('Google failure retry keeps patients on their allowed patient entry route and explains provider outage', () => {
 const result=run(`global.fetch=async()=>Response.json({pending:null});const {GoogleVerification}=require('./src/components/google-verification.tsx');const render=()=>{cursor=0;return GoogleVerification({failed:true,failureCode:'provider_unavailable',retryHref:'/patient'})};(async()=>{render();effect();await tick();const view=render();console.log(JSON.stringify({href:find(view,n=>n.props?.href)?.props.href,text:find(view,n=>n.props?.role==='alert')?.props.children}))})()`);
 assert.equal(result.href,'/patient');
 assert.match(result.text,/ارتباط با گوگل/);
});

test('development patient and registration Google entry normalize before OAuth while linking stays same host',()=>{
 const result=run(`global.fetch=async()=>Response.json({enabled:true});const {GoogleSignIn}=require('./src/components/google-sign-in.tsx');global.window={location:{host:'public.localhost:3100',assign:url=>redirects.push(url)}};const render=()=>{cursor=0;return GoogleSignIn({roles:['patient']})};(async()=>{render();effect();await tick();await find(render(),n=>n.type==='button').props.onClick();console.log(JSON.stringify(redirects))})()`);
 assert.deepEqual(result,['http://localhost:3100/patient']);
});

test('Google pre-entry preserves local role and never redirects a linked account or production host to localhost',()=>{
 for(const scenario of [
  {host:'my.clinic.localhost:3100',intent:'login',role:'receptionist',environment:'test',expected:'http://localhost:3100/login?surface=clinic&role=receptionist',starts:0},
  {host:'my.clinic.localhost:3100',intent:'link',role:'doctor',environment:'test',expected:'https://accounts.google.com/o/oauth2/v2/auth?state=mock',starts:1},
  {host:'my.clinic.localhost:3100',intent:'login',role:'doctor',environment:'production',expected:'https://accounts.google.com/o/oauth2/v2/auth?state=mock',starts:1},
 ]){
  const result=run(`process.env.NODE_ENV=${JSON.stringify(scenario.environment)};const calls=[];global.fetch=async(url,options)=>{calls.push(url);return Response.json(url.endsWith('/status')?{enabled:true}:{url:'https://accounts.google.com/o/oauth2/v2/auth?state=mock'})};const {GoogleSignIn}=require('./src/components/google-sign-in.tsx');global.window={location:{host:${JSON.stringify(scenario.host)},assign:url=>redirects.push(url)}};const render=()=>{cursor=0;return GoogleSignIn({roles:[${JSON.stringify(scenario.role)}],intent:${JSON.stringify(scenario.intent)}})};(async()=>{render();effect();await tick();await find(render(),n=>n.type==='button').props.onClick();await tick();console.log(JSON.stringify({redirects,starts:calls.filter(c=>c.endsWith('/start')).length}))})()`);
  assert.deepEqual(result.redirects,[scenario.expected]);assert.equal(result.starts,scenario.starts);
 }
});
