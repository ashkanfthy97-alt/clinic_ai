import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('search-ui: home exposes labeled GET search, keyboard submit, and length limit', () => {
  const html = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import Page from './src/app/page.tsx'; console.log(renderToStaticMarkup(React.createElement(Page.default ?? Page)));`], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } });
  assert.match(html, /action="\/clinics"/);
  assert.match(html, /method="[gG][eE][tT]"/);
  assert.match(html, /<label[^>]*for="public-search"/);
  assert.match(html, /name="q"/);
  assert.match(html, /maxLength="120"/);
  assert.match(html, /type="submit"/);
});
