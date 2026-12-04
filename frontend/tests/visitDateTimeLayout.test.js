import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const visits = fs.readFileSync(new URL('../src/pages/Visits.jsx', import.meta.url), 'utf8');
const styles = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('new visit and reschedule date/time rows stack on narrow screens', () => {
  assert.match(visits, /vm-visit-date-time grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">\s*<LabeledInput label="Дата візиту"/);
  assert.match(visits, /vm-visit-date-time mt-3 grid grid-cols-1 sm:grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)_auto\]/);
  assert.match(styles, /@media \(max-width: 639px\)\s*\{\s*\.vm-visit-date-time\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
});

test('native date/time pickers use a bounded ordinary wrapper with no native padding or border', () => {
  const helper = visits.slice(visits.indexOf('function LabeledInput('), visits.indexOf('function LabeledSelect('));
  assert.match(helper, /type === 'date' \|\| type === 'time'/);
  assert.match(helper, /type=\{type\}/);
  assert.match(helper, /value=\{value\|\|''\}/);
  assert.match(helper, /onChange=\{\(e\)=>onChange\(e.target.value\)\}/);
  assert.match(helper, /vm-visit-date-time-field[^"]*">\s*\{field\}/);
  assert.match(styles, /\.vm-visit-date-time-field\s*\{[^}]*width: 100%;[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*overflow: hidden;/);
  assert.match(styles, /\.vm-visit-date-time-field \.vm-visit-native-date-time\s*\{[^}]*appearance: none;[^}]*width: 100%;[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*padding: 0 !important;[^}]*border: 0 !important;/);
  assert.match(styles, /::-webkit-date-and-time-value/);
  assert.match(styles, /\.vm-visit-date-time-field:focus-within/);
  assert.match(styles, /\.vm-visit-date-time-field\s*\{\s*min-height: 48px;\s*font-size: 16px;/);
});
