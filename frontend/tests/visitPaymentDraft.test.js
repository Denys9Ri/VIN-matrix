import assert from 'node:assert/strict';
import test from 'node:test';
import { paymentAmountForDraft, visitPaymentDebt } from '../src/utils/visitPaymentDraft.js';

test('each clean opening derives its default from the current server balance', () => {
  assert.equal(paymentAmountForDraft({ debt_amount: '1400.00' }, null), '1400');
  assert.equal(paymentAmountForDraft(null, null), '');
  assert.equal(paymentAmountForDraft({ debt_amount: 3400 }, null), '3400');
  assert.equal(paymentAmountForDraft({ debt_amount: 0 }, null), '');
});

test('refresh within an opening preserves partial and deliberately cleared amounts', () => {
  const updated = { debt_amount: 3400 };
  assert.equal(paymentAmountForDraft(updated, '500'), '500');
  assert.equal(paymentAmountForDraft(updated, ''), '');
});

test('missing or invalid balances never count as fresh paid balances', () => {
  for (const value of [undefined, null, '', '  ', false, NaN, Infinity, -100, 'invalid']) {
    assert.equal(visitPaymentDebt({ debt_amount: value }), null);
    assert.equal(paymentAmountForDraft({ debt_amount: value }, '500'), '');
  }
  assert.equal(visitPaymentDebt({ debt_amount: 0 }), 0);
});
