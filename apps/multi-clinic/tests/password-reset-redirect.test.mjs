import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

test('real password reset page redirects only successful resets to same-host login',()=>{
 const result=execFileSync(process.execPath,['--import','tsx','-e',`
 const React=require('react');React.useId=()=> 'reset';React.useState=initial=>[initial,()=>{}];React.useMemo=f=>f();
 const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime');let replacements=[],refreshes=0;
 React.useContext=c=>c===AppRouterContext?{replace(path){replacements.push(path)},refresh(){refreshes++}}:null;
 global.FormData=class{get(name){return name==='token'?'A'.repeat(43):'new-password-example'}getAll(){return []}};
 const {ApiForm}=require('./src/components/api-form.tsx');const Page=require('./src/app/password-reset/page.tsx').default;
 const form=Page().props.children.find(child=>child?.type===ApiForm);
 const props=form.props;let calls=[];
 (async()=>{for(const ok of [false,true]){replacements=[];refreshes=0;global.fetch=async()=>({ok,status:ok?200:400,json:async()=>({ok})});await ApiForm(props).props.onSubmit({preventDefault(){},currentTarget:{reset(){}}});calls.push({ok,replacements:[...replacements],refreshes});}console.log(JSON.stringify(calls))})().catch(()=>process.exit(1));
 `],{encoding:'utf8',env:{...process.env,NODE_OPTIONS:''}});
 const [failed,success]=JSON.parse(result);
 assert.deepEqual(failed.replacements,[]);
 assert.equal(failed.refreshes,0);
 assert.deepEqual(success.replacements,['/login']);
 assert.equal(success.refreshes,1);
});
