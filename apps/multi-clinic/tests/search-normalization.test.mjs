import test from 'node:test';
import assert from 'node:assert/strict';

test('search-normalization: normalizes Persian letters and spacing; bounds raw input', async () => {
  const module = await import('../src/lib/tenancy/search.ts').catch(() => ({}));
  assert.equal(typeof module.normalizePublicSearchQuery, 'function', 'public search normalizer must exist');
  const normalize = module.normalizePublicSearchQuery;
  assert.equal(normalize('  كلينيك\u200cياس   تهران  '), 'کلینیک یاس تهران');
  assert.equal(normalize('کلینیک یاس تهران'), 'کلینیک یاس تهران');
  assert.equal(normalize(' \t\u200c '), '');
  assert.equal(normalize(''), '');
  assert.equal(normalize('ی'.repeat(120)), 'ی'.repeat(120));
  assert.equal(normalize('ی'.repeat(121)), null);
  assert.equal(normalize(' '.repeat(121)), null);
});
