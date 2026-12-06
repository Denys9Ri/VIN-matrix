export function visitPaymentDebt(finance) {
  const value = finance?.debt_amount;
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !value.trim())) return null;
  const debt = Number(value);
  return Number.isFinite(debt) && debt >= 0 ? debt : null;
}

export function paymentAmountForDraft(finance, customAmount) {
  const debt = visitPaymentDebt(finance);
  if (debt === null) return '';
  // A cleared field is still a deliberate edit. Only null means auto-fill.
  return customAmount ?? (debt > 0 ? String(debt) : '');
}
