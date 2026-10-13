import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

test("assistant note confirmation invokes the encounter refresh callback after saving", () => {
  const output = execFileSync(process.execPath, ["--import", "tsx", "-e", `const React=require('react');const state=[];let cursor=0;React.useState=initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];};const {AssistantPanel}=require('./src/components/assistant-panel.tsx');let refreshes=0,calls=0;global.fetch=async(_url,options)=>{calls++;const body=JSON.parse(options.body);return {ok:true,json:async()=>body.action==='confirm_draft'?{ok:true}:{confirmationToken:'one-time',summary:'پیش‌نویس آماده'} };};const render=()=>{cursor=0;return AssistantPanel({clinicId:'clinic',role:'doctor',patientId:'patient',appointmentId:'appointment',onDraftSaved(){refreshes++;}});};const find=(node,predicate)=>{if(!node)return null;if(Array.isArray(node))for(const item of node){const found=find(item,predicate);if(found)return found;}if(typeof node!=='object')return null;if(predicate(node))return node;if(node.props?.children)return find(node.props.children,predicate);return null;};const click=(view,label)=>find(view, node=>node.type==='button'&&node.props.children===label);(async()=>{let view=render();find(view,node=>node.type==='textarea').props.onChange({target:{value:'یادداشت ثبت‌شده'}});view=render();await click(view,'آماده‌سازی برای بازبینی').props.onClick();view=render();await click(view,'تأیید و ثبت در پرونده').props.onClick();console.log(JSON.stringify({calls,refreshes}));})().catch(error=>{console.error(error);process.exit(1);});`], { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
  const result = JSON.parse(output);
  assert.equal(result.calls, 2);
  assert.equal(result.refreshes, 1);
});
