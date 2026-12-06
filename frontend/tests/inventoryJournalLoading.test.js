import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/Inventory.jsx', import.meta.url), 'utf8');
const journal = source.slice(source.indexOf('function InventoryJournal('), source.indexOf('function MovementTable('));

test('stock page loads its categories, items, and suppliers without requesting movement history', () => {
  const startup = source.slice(source.indexOf('const load = async'), source.indexOf('const filtered = useMemo'));
  for (const route of ['/api/categories/', '/api/inventory/', '/api/suppliers/']) assert.ok(startup.includes(route), route);
  assert.ok(!startup.includes('/api/stock-movements/'));
  assert.match(source, /tab === 'history' && <InventoryJournal revision=\{journalRevision\}/);
});

test('journal can refresh after stock mutations or a manual reload, without accepting stale results', () => {
  assert.match(source, /if \(refreshJournal\) setJournalRevision/);
  assert.match(source, /load\(\{ refreshJournal: false \}\)/);
  assert.match(journal, /\/api\/stock-movements\//);
  assert.match(journal, /return \(\) => controller\.abort\(\)/);
  assert.equal(journal.match(/!controller\.signal\.aborted/g)?.length, 2);
  assert.match(journal, /setRefresh\(\(value\) => value \+ 1\)/);
  assert.match(journal, /role="status"/);
  assert.match(journal, /role="alert"/);
});
