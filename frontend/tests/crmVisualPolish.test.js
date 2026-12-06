import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const css = read('styles/client-crm.css');
const crm = read('pages/ClientsCRMStage5.jsx');

test('the desktop profile joins its header and content at the same corners without clipping descendants', () => {
  assert.match(crm, /vm-crm-profile-desktop[^}]*} overflow-visible/);
  assert.match(crm, /className="vm-crm-profile-header /);
  assert.match(css, /\.vm-crm-profile-desktop\s*\{[^}]*--vm-crm-profile-radius: 28px;[^}]*border-radius: var\(--vm-crm-profile-radius\)/);
  assert.match(css, /\.vm-crm-profile-header\s*\{[^}]*border-radius: var\(--vm-crm-profile-radius, 0px\) var\(--vm-crm-profile-radius, 0px\) 0 0/);
  assert.match(css, /\.vm-crm-profile-desktop \.vm-crm-tabpanel\s*\{[^}]*border-radius: 0 0 var\(--vm-crm-profile-radius\) var\(--vm-crm-profile-radius\)/);
});

test('selected CRM rows are tinted in both themes without a light utility shadow, with optional motion', () => {
  const line = crm.split('\n').find((part) => part.includes('vm-crm-client-card'));
  assert.match(line, /data-selected=\{active \? 'true'/);
  assert.doesNotMatch(line, /shadow-/);
  assert.match(css, /html\[data-vm-theme="dark"\] \.vm-crm-client-card\[data-selected="true"\]/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*\.vm-crm-tabpanel:not\(\[hidden\]\)\s*\{\s*animation: vm-crm-appear/);
});
