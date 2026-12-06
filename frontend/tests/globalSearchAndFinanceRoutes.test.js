import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const nginx = await readFile(new URL('../nginx.conf', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
const searchBox = await readFile(new URL('../src/components/search/GlobalSearchBox.jsx', import.meta.url), 'utf8');

test('nginx serves the protected SPA for direct /finance navigation, without swallowing public 404s', () => {
  assert.match(app, /path="finance" element={<Finance \/>}/);
  const fallback = nginx.match(/location ~ (\^\/[^\s]+) \{([^}]+)\}/);
  assert.ok(fallback);
  const routes = new RegExp(fallback[1]);
  assert.ok(routes.test('/finance'));
  assert.ok(routes.test('/finance/'));
  assert.equal(routes.test('/finance-public'), false);
  assert.equal(routes.test('/unknown-public-url'), false);
  assert.match(fallback[2], /try_files \$uri \$uri\/ @protected_spa/);
  const protectedSpa = nginx.match(/location @protected_spa \{([^}]+)\}/);
  assert.ok(protectedSpa);
  assert.match(protectedSpa[1], /try_files \/index\.html =404/);
  assert.match(protectedSpa[1], /X-Robots-Tag "noindex, nofollow, noarchive"/);
  assert.match(fallback[2], /X-Robots-Tag "noindex, nofollow, noarchive"/);
  assert.match(nginx, /location \/ \{\s*try_files \$uri \$uri\/ =404;/);
});

test('header search binds results to the current input and ignores obsolete responses', () => {
  assert.match(searchBox, /api\.get\('\/api\/global-search\/'/);
  assert.match(searchBox, /searchResponse\?\.query === trimmedQuery/);
  assert.match(searchBox, /signal: controller\.signal/);
  assert.match(searchBox, /controller\.abort\(\)/);
  assert.match(searchBox, /if \(!controller\.signal\.aborted\)/);
  assert.match(searchBox, /!loading && error/);
  assert.match(searchBox, /!loading && !error && results\.length === 0/);
  assert.doesNotMatch(searchBox, /setSearchResponse\(\{ query: trimmedQuery, results:[^}]+\}\);\s*setOpen\(true\)/);
});
