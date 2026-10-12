import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
function render(source) {
  return execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime');const wrap=node=>React.createElement(AppRouterContext.Provider,{value:{refresh(){},replace(){}}},node);${source}`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } },
  );
}
test("admin verified attribute checklist uses labeled choices", () => {
  const html = render(
    `const {ApiForm}=require('./src/components/api-form.tsx');console.log(renderToStaticMarkup(wrap(React.createElement(ApiForm,{endpoint:'/test',submitLabel:'Review',fields:[{name:'verifiedAttributes',label:'Verified',type:'checkboxes',options:[{value:'name',label:'Name'},{value:'publicPhone',label:'Phone'}]}]}))));`,
  );
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 2);
  assert.match(html, /value="publicPhone"/);
});
test("owner media screen has file limits, alt text, replacement and review status", () => {
  const html = render(
    `const {ClinicMediaManager}=require('./src/components/clinic-media-manager.tsx');console.log(renderToStaticMarkup(wrap(React.createElement(ClinicMediaManager,{clinicId:'clinic',items:[{id:'media',alt:'Image',decorative:false,status:'pending_review',reviewReason:null}]}))));`,
  );
  assert.match(html, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(html, /maxLength="300"/);
  assert.match(html, /value="media"/);
  assert.match(html, /در انتظار بررسی/);
  assert.match(html, /۵ MiB/);
});
