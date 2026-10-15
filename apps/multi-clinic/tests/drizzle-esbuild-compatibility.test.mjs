import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

test('Drizzle loader retains synchronous and asynchronous TypeScript transforms with patched esbuild', async () => {
  const require = createRequire(import.meta.url);
  const loaderRequire = createRequire(require.resolve('@esbuild-kit/core-utils'));
  assert.equal(loaderRequire('esbuild').version, '0.25.12');
  const { transform, transformSync } = require('@esbuild-kit/core-utils');
  const code = 'export const config: { enabled: boolean } = { enabled: true };';
  for (const result of [transformSync(code, 'compatibility.ts'), await transform(code, 'compatibility.ts')]) {
    assert.equal(typeof result.code, 'string');
    assert.match(result.code, /enabled/);
    assert.doesNotMatch(result.code, /enabled: boolean/);
  }
});
