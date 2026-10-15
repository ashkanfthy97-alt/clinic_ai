import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
function render(specialty) {
 const code=`require.extensions['.css']=m=>m.exports={__esModule:true,default:new Proxy({},{get:(_,k)=>String(k)})};const React=require('react');React.useEffect=()=>{};React.useState=v=>[typeof v==='function'?v():v,()=>{}];const {ReferenceClinicDashboard}=require('./src/components/reference-clinic-dashboard.tsx');const {ClinicAssistantLauncher}=require('./src/components/dental/assistant-launcher.tsx');const tree=ReferenceClinicDashboard({clinicId:'clinic',clinicName:'demo',specialty:${JSON.stringify(specialty)},role:'doctor',visits:[{appointmentId:'selected-visit',patientId:'patient',startsAt:'2030-01-01T09:00:00Z',endsAt:'2030-01-01T09:30:00Z',status:'confirmed',dentistName:'doctor',specialty:${JSON.stringify(specialty)}}],patients:[{patientId:'patient',code:'1',profile:{firstName:'demo',lastName:'patient',phone:''}}]});let links=[],assistant;function walk(n){if(!n)return;if(Array.isArray(n)){n.forEach(walk);return;}if(typeof n!=='object')return;if(n.props?.href)links.push(n.props.href);if(n.type===ClinicAssistantLauncher)assistant={key:n.key,...n.props};walk(n.props?.children)}walk(tree);console.log(JSON.stringify({links,assistant}));`;
 return JSON.parse(execFileSync(process.execPath,['--import','tsx','-e',code],{encoding:'utf8'}));
}
test('doctor navigation and floating assistant retain selected encounter',()=>{
 const {links,assistant}=render('دندان‌پزشکی');
 assert.ok(links.some(link=>link.endsWith('/treatments?appointment=selected-visit')));
 for(const link of links.filter(link=>link.includes('/patients/patient')))assert.match(link,/appointment=selected-visit/);
 assert.equal(assistant.patientId,'patient');assert.equal(assistant.appointmentId,'selected-visit');assert.match(assistant.key,/selected-visit/);
});
test('non-dental doctors use the specialty encounter, without dental treatment destination',()=>{
 for(const specialty of ['داخلی','غربالگری','فیزیوتراپی']){
  const {links}=render(specialty);assert.ok(links.some(link=>link.endsWith('/encounter?appointment=selected-visit')));assert.ok(!links.some(link=>/\/(treatments|chart)\?/.test(link)));
 }
});
