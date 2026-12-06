const FINAL = new Set(['DONE', 'COMPLETED', 'ISSUED']);
const NON_CONSUMED = new Set(['UNAVAILABLE', 'RETURNED', 'DEFECTIVE', 'CANCELLED']);

export function visitStockWriteOffReady(status, options = [], isStore = false) {
  if (FINAL.has(status)) return true;
  const accepted = isStore ? ['done'] : ['ready', 'done'];
  return options.some((entry) => entry.key === status
    && entry.is_active !== false
    && accepted.includes(entry.semantic_role));
}

export function visitStockLine(part = {}) {
  if (part.stock_status === 'sold' || part.stock_status === 'written_off') {
    return { status: 'deducted', quantity: 0, canWriteOff: false };
  }
  const quantity = Number(part.reserved_quantity);
  if (part.stock_status === 'reserved') {
    const confirmed = !!part.inventory_item && Number.isInteger(quantity) && quantity > 0;
    return {
      status: 'reserved',
      quantity: confirmed ? quantity : 0,
      canWriteOff: confirmed && !NON_CONSUMED.has(part.status),
    };
  }
  return { status: 'none', quantity: 0, canWriteOff: false };
}
