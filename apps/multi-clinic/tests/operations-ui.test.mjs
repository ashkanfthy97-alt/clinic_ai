import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
test("Persian operations screens expose empty, role-specific, current-data and local-time controls", () => {
  const html = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime');const {OperationsPanel}=require('./src/components/clinic-operations.tsx');const data={branches:[{id:'branch',name:'مرکزی',city:'تهران',address:'نشانی',timeZone:'Asia/Tehran',active:true,accessibility:[],isPublished:true}],practitioners:[],services:[],schedules:[],exceptions:[],branchAssignments:[],serviceAssignments:[],serviceLocations:[]};const render=(role,section)=>renderToStaticMarkup(React.createElement(AppRouterContext.Provider,{value:{refresh(){},replace(){}}},React.createElement(OperationsPanel,{clinicId:'clinic',role,section,data,members:[]})));console.log(JSON.stringify({owner:render('owner','branches'),reception:render('receptionist','branches'),schedule:render('owner','schedules'),empty:render('doctor','practitioners')}));`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  );
  const result = JSON.parse(html);
  assert.match(result.owner, /مرکزی/);
  assert.match(result.owner, /ذخیره شعبه/);
  assert.doesNotMatch(result.reception, /ذخیره شعبه/);
  assert.match(result.schedule, /type="time"/);
  assert.match(result.schedule, /type="datetime-local"/);
  assert.match(result.empty, /هنوز پزشکی ثبت نشده/);
  let branchScopeSelects = 0;
  for (const select of result.schedule.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/g,
  ))
    if (/name="practitionerId"/.test(select[1]) && /value=""/.test(select[2])) {
      branchScopeSelects++;
      assert.doesNotMatch(select[1], /required/);
    }
  assert.equal(branchScopeSelects, 2);
  assert.match(result.owner, /name="buildingName"/);
});
test("editing assignments retains the checked branch selection", () => {
  const html = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime');const {ApiForm}=require('./src/components/api-form.tsx');console.log(renderToStaticMarkup(React.createElement(AppRouterContext.Provider,{value:{refresh(){},replace(){}}},React.createElement(ApiForm,{endpoint:'/test',submitLabel:'Save',fields:[{name:'branchIds',label:'Branches',type:'checkboxes',value:'branch-a',options:[{value:'branch-a',label:'A'},{value:'branch-b',label:'B'}]}]}))));`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  );
  assert.equal((html.match(/checked=""/g) ?? []).length, 1);
  assert.match(html, /checked="" value="branch-a"/);
});
test("editing the first break preserves additional saved breaks", () => {
  const serialized = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `const {OperationsPanel}=require('./src/components/clinic-operations.tsx');const {ApiForm}=require('./src/components/api-form.tsx');const breaks=[{startMinute:600,endMinute:630},{startMinute:750,endMinute:780}];const data={branches:[{id:'branch',name:'Branch',timeZone:'Asia/Tehran'}],practitioners:[],services:[],schedules:[{id:'schedule',branchId:'branch',practitionerId:null,weekday:1,startMinute:540,endMinute:1020,breaks,active:true}],exceptions:[],branchAssignments:[],serviceAssignments:[],serviceLocations:[]};const node=OperationsPanel({clinicId:'clinic',role:'owner',section:'schedules',data,members:[]});const find=n=>Array.isArray(n)?n.map(find).find(Boolean):n&&n.props?(n.type===ApiForm&&n.props.fixedValues?.id==='schedule'?n:find(n.props.children)):null;console.log(JSON.stringify(find(node).props.fixedValues));`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  );
  assert.equal(
    JSON.parse(serialized).breaks,
    JSON.stringify([{ startMinute: 750, endMinute: 780 }]),
  );
});
