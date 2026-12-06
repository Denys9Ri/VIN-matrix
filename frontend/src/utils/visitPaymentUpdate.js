import { visitPaymentDebt } from './visitPaymentDraft.js';

export const VISIT_PAYMENT_UPDATED = 'vinmatrix:visit-payment-updated';

export function publishVisitPaymentUpdate(visitId, finance) {
  window.dispatchEvent(new CustomEvent(VISIT_PAYMENT_UPDATED, { detail: { visitId, finance } }));
}

export function applyVisitPaymentUpdate(visit, update) {
  const id = visit?.id ?? visit?.visit_id ?? visit?.pk;
  if (id == null || update?.visitId == null || String(id) !== String(update.visitId)) return visit;

  const debt = visitPaymentDebt(update.finance);
  const paid = visitPaymentDebt({ debt_amount: update.finance?.paid_amount });
  if (debt === null || paid === null) return visit;

  const amounts = { paid_amount: paid, debt_amount: debt };
  return {
    ...visit,
    ...amounts,
    ...(visit.finance ? { finance: { ...visit.finance, ...amounts } } : {}),
  };
}

// A visit GET already in flight when a payment succeeds may still return its
// old balance. Reconcile only those requests; later reads stay authoritative.
export function createVisitPaymentReadTracker() {
  const pending = new Set();
  return {
    start() {
      const updates = new Map();
      pending.add(updates);
      return {
        apply: (visit) => applyVisitPaymentUpdate(visit, updates.get(String(visit?.id ?? visit?.visit_id ?? visit?.pk))),
        finish: () => pending.delete(updates),
      };
    },
    record(update) {
      if (update?.visitId == null) return;
      if (visitPaymentDebt(update.finance) === null ||
          visitPaymentDebt({ debt_amount: update.finance?.paid_amount }) === null) return;
      for (const updates of pending) updates.set(String(update.visitId), update);
    },
  };
}
