import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const harness = `const Module=require('node:module'),load=Module._load;let configured=true,allowed=true,rateAllowed=true,fail=false,providers=0,releases=0;const limits=[];Module._load=function(id,...rest){if(id==='@/lib/http')return{isSameOriginMutation:()=>allowed,genericFailure:status=>Response.json({error:'rejected'},{status:status??400}),readJsonObject:request=>request.json()};if(id==='@/lib/auth/rate-limit')return{canAttemptRateLimitedRequest:async()=>rateAllowed,consumeAuthRateLimit:async input=>{limits.push(input);return rateAllowed}};if(id==='@/lib/assistant/provider-limits')return{acquireProviderLease:async()=>({ok:true,signal:new AbortController().signal,release:async()=>{releases++}})};if(id==='@/lib/public-assistant/chat-provider')return{getPublicChatConfig:()=>configured?{}:null,interpretPublicChat:async()=>{providers++;if(fail)throw Error('private-provider-key');return{intent:'search',query:'دندان'}}};return load.call(this,id,...rest)};const {POST,GET}=require('./src/app/api/public/appointment-chat/route.ts');const request=body=>new Request('http://localhost:3100/api/public/appointment-chat',{method:'POST',body:JSON.stringify(body)});`;
function run(code){return JSON.parse(execFileSync(process.execPath,['--conditions=react-server','--import','tsx','-e',harness+code],{encoding:'utf8',env:{...process.env,NODE_OPTIONS:''}}));}
test('public chat requires exact origin and consent before provider use',()=>{
 const result=run(`(async()=>{allowed=false;const origin=(await POST(request({message:'دندان',consent:true}))).status;allowed=true;const consent=(await POST(request({message:'دندان'}))).status;console.log(JSON.stringify({origin,consent,providers}))})();`);
 assert.deepEqual(result,{origin:403,consent:400,providers:0});
});
test('disabled provider status is honest and uses basic guidance without paid calls',()=>{
 const result=run(`(async()=>{configured=false;const status=await (await GET()).json();const response=await POST(request({message:'سلام',consent:true}));console.log(JSON.stringify({status,body:await response.json(),providers,cache:response.headers.get('cache-control')}))})();`);
 assert.equal(result.status.configured,false);assert.equal(result.body.mode,'basic');assert.equal(result.providers,0);assert.equal(result.cache,'no-store');assert.match(result.body.reply,/سلام/);
});
test('connected mode admits bounded operations and always releases lease on provider failure',()=>{
 const result=run(`(async()=>{const success=await (await POST(request({message:'همان دندان',history:['دندان'],consent:true}))).json();fail=true;const failure=await (await POST(request({message:'دکتر داخلی',consent:true}))).json();console.log(JSON.stringify({success,failure,providers,releases,limits}))})();`);
 assert.equal(result.success.mode,'connected');assert.equal(result.success.query,'دندان');assert.equal(result.failure.mode,'basic');assert.equal(JSON.stringify(result.failure).includes('private-provider-key'),false);assert.equal(result.releases,2);assert.equal(result.providers,2);assert.equal(result.limits.some(limit=>limit.maximum===500&&limit.windowMs===86400000),true);
});
test('exhausted budgets fall back without invoking provider or claiming connection',()=>{
 const result=run(`(async()=>{rateAllowed=false;const body=await (await POST(request({message:'دندان',consent:true}))).json();console.log(JSON.stringify({body,providers}))})();`);
 assert.equal(result.body.mode,'basic');assert.equal(result.providers,0);assert.match(result.body.notice,/ساده/);
});
