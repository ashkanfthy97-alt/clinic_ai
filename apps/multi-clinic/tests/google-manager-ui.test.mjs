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
