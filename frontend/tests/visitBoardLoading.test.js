import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { sharePendingRead } from '../src/utils/sharePendingRead.js';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('settings share one in-flight read per signed-in session, not cached values or errors', async () => {
  const calls = [];
  const load = sharePendingRead(() => new Promise((resolve, reject) => calls.push({ resolve, reject })));
  const first = load('token A');
  assert.equal(first, load('token A'));
  const other = load('token B');
  assert.notEqual(first, other);
  await Promise.resolve();
  assert.equal(calls.length, 2);
  calls[0].resolve('old A');
  calls[1].resolve('B');
  assert.equal(await first, 'old A');
  await other;
  const next = load('token A');
  assert.notEqual(first, next);
  await Promise.resolve();
  calls[2].reject(new Error('unavailable'));
  await assert.rejects(next, /unavailable/);
  const retry = load('token A');
  await Promise.resolve();
  calls[3].resolve('new A');
  assert.equal(await retry, 'new A');
});

test('visit board uses an immediate cancellable read and only debounces a changed search', () => {
  const visits = read('pages/Visits.jsx');
  assert.match(visits, /if \(!waitForTyping\) \{\s*fetchData\(\)/);
  assert.match(visits, /waitForTyping = searchQuery.trim\(\) && searchQuery !== lastSearch.current/);
  assert.match(visits, /signal: request.signal/);
  assert.match(visits, /if \(boardRequest.current !== request\) return;\s*setVisits\(listOf\(response.data\).map\(paymentRead.apply\)\)/);
  assert.match(visits, /WorkspacePending board compact/);
  assert.doesNotMatch(visits.slice(visits.indexOf('const fetchData ='),visits.indexOf('const waitForTyping')), /Promise.all|\/api\/services/);
});
