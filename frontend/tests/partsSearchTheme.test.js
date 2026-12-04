import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/pages/UniversalSearch.jsx', import.meta.url), 'utf8');
const styles = fs.readFileSync(new URL('../src/styles/sky-glass-dark.css', import.meta.url), 'utf8');

test('parts search retains the light theme shadow and identifies the search history', () => {
  assert.match(source, /vm-parts-search-form[^"]*shadow-xl shadow-slate-200\/50/);
  assert.match(source, /vm-parts-search-recent[^"]*flex-wrap/);
  assert.match(source, /onSubmit=\{handleSearchFormSubmit\}/);
});

test('dark search uses a subtle blue desktop shadow and no mobile glow', () => {
  assert.match(styles, /html\[data-vm-theme="dark"\] \.vm-parts-search-form\s*\{\s*box-shadow: 0 4px 12px rgba\(3, 10, 24, \.40\), 0 0 10px rgba\(101, 199, 251, \.09\);/);
  assert.match(styles, /html\[data-vm-theme="dark"\] \.vm-parts-search-recent\s*\{[^}]*margin-top: 4px;/);
  assert.match(styles, /@media \(max-width: 767px\)\s*\{\s*html\[data-vm-theme="dark"\] \.vm-parts-search-form\s*\{\s*box-shadow: none;/);
});
