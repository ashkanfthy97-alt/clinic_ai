import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('search-ui: home exposes labeled GET search, keyboard submit, and length limit', () => {
  const html = execFileSync(process.execPath, ['--import', 'tsx', '-e', `require.extensions['.css'] = module => { module.exports = {}; }; const React = require('react'); const {renderToStaticMarkup} = require('react-dom/server'); const Page = require('./src/components/reference-home.tsx'); console.log(renderToStaticMarkup(React.createElement(Page.default ?? Page)));`], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } });
  assert.match(html, /action="\/clinics"/);
  assert.match(html, /method="[gG][eE][tT]"/);
  assert.match(html, /<label[^>]*for="public-search"/);
  assert.match(html, /name="q"/);
  assert.match(html, /maxLength="120"/);
  assert.match(html, /type="submit"/);
});

test('search-ui: blank submit leaves the field enabled for return navigation', () => {
  const script = `
    const React = require('react');
    const { renderToStaticMarkup } = require('react-dom/server');
    const runtime = require('react/jsx-runtime');
    let submit;
    for (const name of ['jsx', 'jsxs']) {
      const original = runtime[name];
      runtime[name] = (type, props, ...rest) => {
        if (type === 'form' && props.action === '/clinics') submit = props.onSubmit;
        return original(type, props, ...rest);
      };
    }
    const { PublicSearchForm } = require('./src/components/public-search.tsx');
    renderToStaticMarkup(React.createElement(PublicSearchForm));
    if (!submit) throw new Error('No production submit handler captured');
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.FormData = class { get() { return ''; } };
    const field = { disabled: false };
    let prevented = false;
    submit({ currentTarget: { elements: { namedItem: () => field } }, preventDefault() { prevented = true; } });
    console.log(JSON.stringify({ disabled: field.disabled, prevented }));
  `;
  const result = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '-e', script], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } }));
  assert.equal(result.disabled, false, 'blank search must not leave the input disabled across browser Back');
  assert.equal(result.prevented, false, 'blank search must retain native GET navigation');
});
