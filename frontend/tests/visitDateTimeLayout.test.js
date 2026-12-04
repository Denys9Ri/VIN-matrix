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

test('native visit date/time inputs are constrained without replacing the picker', () => {
  const helper = visits.slice(visits.indexOf('function LabeledInput('), visits.indexOf('function LabeledSelect('));
  assert.match(helper, /type === 'date' \|\| type === 'time'/);
  assert.match(helper, /type=\{type\}/);
  assert.match(helper, /vm-visit-native-date-time/);
  assert.match(styles, /\.vm-visit-native-date-time\s*\{[^}]*width: 100%;[^}]*min-width: 0;[^}]*max-width: 100%;/);
  assert.match(styles, /::-webkit-date-and-time-value/);
  assert.match(styles, /\.vm-visit-native-date-time\s*\{\s*font-size: 16px;/);
});
