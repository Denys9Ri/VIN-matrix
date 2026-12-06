import assert from 'node:assert/strict';
import test from 'node:test';
import { applyVisitPaymentUpdate, createVisitPaymentReadTracker } from '../src/utils/visitPaymentUpdate.js';

test('a confirmed partial or full payment updates the open visit and underlying board record by id', () => {
  const parts = [{ id: 23 }];
  const initial = { id: 74, comment: 'Untouched', parts, paid_amount: 0, debt_amount: 3400, finance: { profit: 900, debt_amount: 3400 } };
  const partial = { visitId: '74', finance: { paid_amount: '1000.00', debt_amount: 2400 } };
  const updated = applyVisitPaymentUpdate(initial, partial);
  assert.deepEqual([updated.paid_amount, updated.debt_amount], [1000, 2400]);
  assert.equal(updated.parts, parts);
  assert.equal(updated.comment, initial.comment);
  assert.deepEqual(updated.finance, { profit: 900, paid_amount: 1000, debt_amount: 2400 });
  const other = { id: 75, paid_amount: 200, debt_amount: 0 };
  assert.equal(applyVisitPaymentUpdate(other, partial), other);
  assert.equal(applyVisitPaymentUpdate(null, partial), null);
  const completed = applyVisitPaymentUpdate(updated, { visitId: 74, finance: { paid_amount: 3400, debt_amount: 0 } });
  assert.deepEqual([completed.paid_amount, completed.debt_amount], [3400, 0]);
});

test('missing or invalid confirmed balances do not overwrite existing values', () => {
  const visit = { id: 74, paid_amount: 0, debt_amount: 3400 };
  assert.equal(applyVisitPaymentUpdate(visit, { visitId: 74, finance: { debt_amount: 0 } }), visit);
  assert.equal(applyVisitPaymentUpdate(visit, { visitId: 74, finance: { paid_amount: 0, debt_amount: null } }), visit);
});

test('late board or selected-visit reads cannot restore debt from before a confirmed payment', () => {
  const tracker = createVisitPaymentReadTracker();
  const stale = { id: 74, debt_amount: 3400, paid_amount: 0 };
  const boardRead = tracker.start();
  const visitRead = tracker.start();
  tracker.record({ visitId: 74, finance: { paid_amount: 1000, debt_amount: 2400 } });
  const afterPartial = tracker.start();
  tracker.record({ visitId: 74, finance: { paid_amount: 3400, debt_amount: 0 } });
  for (const read of [boardRead, visitRead, afterPartial]) {
    assert.equal(read.apply(stale).debt_amount, 0);
    read.finish();
  }
  const afterNewService = tracker.start();
  const updated = { id: 74, debt_amount: 400, paid_amount: 3400 };
  assert.equal(afterNewService.apply(updated), updated);
  afterNewService.finish();
});
