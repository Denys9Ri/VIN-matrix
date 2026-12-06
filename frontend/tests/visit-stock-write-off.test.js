import assert from 'node:assert/strict';
import test from 'node:test';
import { visitStockLine, visitStockWriteOffReady } from '../src/utils/visitStockWriteOff.js';

test('stock write-off uses a confirmed line reservation, not billing quantity', () => {
  const part = { stock_status: 'reserved', status: 'ARRIVED', inventory_item: 9, reserved_quantity: '1', quantity: '3' };
  assert.deepEqual(visitStockLine(part), { status: 'reserved', quantity: 1, canWriteOff: true });
  assert.deepEqual(visitStockLine({ ...part, reserved_quantity: 0 }), { status: 'reserved', quantity: 0, canWriteOff: false });
  assert.equal(visitStockLine({ ...part, status: 'UNAVAILABLE' }).canWriteOff, false);
  assert.equal(visitStockLine({ ...part, stock_status: 'none' }).status, 'none');
});

test('a sold or previously written-off line cannot be submitted again', () => {
  for (const stock_status of ['sold', 'written_off']) {
    assert.deepEqual(visitStockLine({ stock_status }), { status: 'deducted', quantity: 0, canWriteOff: false });
  }
});

test('the ready gate includes active custom STO statuses but not store dispatch', () => {
  assert.equal(visitStockWriteOffReady('DONE'), true);
  assert.equal(visitStockWriteOffReady('IN_PROGRESS'), false);
  assert.equal(visitStockWriteOffReady('MY_READY', [{ key: 'MY_READY', semantic_role: 'ready' }]), true);
  assert.equal(visitStockWriteOffReady('MY_READY', [{ key: 'MY_READY', semantic_role: 'ready', is_active: false }]), false);
  assert.equal(visitStockWriteOffReady('MY_READY', [{ key: 'MY_READY', semantic_role: 'ready' }], true), false);
});
