import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
test("the real reusable form submit handler permits a second successful operation", () => {
  const result = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `const React=require('react');const state=[];let cursor=0;React.useId=()=> 'form';React.useState=initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];};let refreshes=0,successes=0;const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime');React.useContext=context=>context===AppRouterContext?{refresh(){refreshes++;},replace(){}}:null;React.useMemo=factory=>factory();let name='First',calls=0;global.FormData=class{get(){return name;}getAll(){return [name];}};global.fetch=async()=>{calls++;return {ok:true,json:async()=>({ok:true})};};const {ApiForm}=require('./src/components/api-form.tsx');const render=()=>{cursor=0;return ApiForm({endpoint:'/operation',submitLabel:'Save',refresh:true,onSuccess(){successes++;},fields:[{name:'name',label:'Name',required:true}]});};const event={preventDefault(){},currentTarget:{reset(){}}};(async()=>{await render().props.onSubmit(event);name='Second';const after=render();const button=after.props.children.find(x=>x?.type==='button');await after.props.onSubmit(event);console.log(JSON.stringify({calls,refreshes,successes,disabled:button.props.disabled}));})().catch(error=>{console.error(error);process.exit(1);});`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  );
  const outcome = JSON.parse(result);
  assert.equal(outcome.disabled, false);
  assert.equal(outcome.calls, 2);
  assert.equal(outcome.refreshes, 2);
  assert.equal(outcome.successes, 2, "a successful save invokes its caller so the encounter can refetch notes");
});
