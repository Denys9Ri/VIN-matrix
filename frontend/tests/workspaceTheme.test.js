import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readTheme, nextTheme, storeTheme, WORKSPACE_THEME_KEY } from '../src/utils/workspaceTheme.js';

test('light is the default; dark preference is persisted and reversible', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readTheme(storage), 'light');
  storeTheme(nextTheme(readTheme(storage)), storage);
  assert.equal(values.get(WORKSPACE_THEME_KEY), 'dark');
  assert.equal(readTheme(storage), 'dark');
  storeTheme(nextTheme(readTheme(storage)), storage);
  assert.equal(readTheme(storage), 'light');
  values.set(WORKSPACE_THEME_KEY, 'invalid');
  assert.equal(readTheme(storage), 'light');
});

test('storage failures do not prevent rendering', () => {
  const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readTheme(storage), 'light');
  assert.doesNotThrow(() => storeTheme('dark', storage));
});

test('night styles are global and screen-only', () => {
  const css = fs.readFileSync(new URL('../src/styles/sky-glass-dark.css', import.meta.url), 'utf8');
  assert.match(css, /@media screen/);
  assert.match(css, /html\[data-vm-theme="dark"\]/);
  assert.doesNotMatch(css, /filter:\s*invert/);
  const layout = fs.readFileSync(new URL('../src/components/layout/MainLayout.jsx', import.meta.url), 'utf8');
  const header = fs.readFileSync(new URL('../src/components/layout/Header.jsx', import.meta.url), 'utf8');
  assert.match(layout, /data-vm-theme=\{theme\}/);
  assert.match(header, /onClick=\{onToggleTheme\}/);
  assert.match(header, /aria-pressed=\{theme === 'dark'\}/);
});

test('global theme covers routes outside the workspace and keeps analytics gradients', () => {
  const root = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const provider = fs.readFileSync(new URL('../src/components/theme/SiteTheme.jsx', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/styles/sky-glass-dark.css', import.meta.url), 'utf8');
  assert.ok(root.includes('<SiteThemeProvider>'));
  assert.ok(root.includes('<PublicThemeToggle />'));
  assert.ok(provider.includes('document.documentElement.dataset.vmTheme = theme'));
  assert.ok(css.includes('.vm-sky-register'));
  assert.ok(css.includes('.vm-sky-login'));
  assert.ok(css.includes('.vf-page'));
  assert.ok(css.includes('.vm-analytics-bar-revenue { background:linear-gradient'));
});

test('CRM and both warehouse modes share the workspace night canvas without changing their light tint', () => {
  const read = (file) => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const css = read('styles/sky-glass-dark.css');
  const clients = read('pages/ClientsCRMStage5.jsx');
  const warehouse = read('pages/InventoryStage6.jsx');
  for (const page of [clients, warehouse]) {
    assert.match(page, /className="[^"]*vm-workspace-canvas[^"]*bg-slate-50\/40/);
  }
  assert.match(warehouse, /vm-workspace-canvas[\s\S]*mode === 'control' \? \([\s\S]*<InventoryControlPanel[\s\S]*<Inventory initialTab/);
  assert.match(css, /html\[data-vm-theme="dark"\] body \.vm-main-layout \.vm-workspace-canvas\s*\{\s*background-color: transparent;/);
  assert.match(css, /html\[data-vm-theme="dark"\] body \.vm-crm-tabpanel\s*\{\s*background-color: var\(--vm-surface-soft, #192b42\);/);
});
