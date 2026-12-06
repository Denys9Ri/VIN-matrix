export const SUPPLIER_SETTINGS_URL = '/inventory?section=suppliers';

export function defaultPartSalePrice(part, marginValue) {
  const retail = Number(part?.sell_price);
  const usesStockPrice = Boolean(part?.is_local && Number.isFinite(retail) && retail > 0);
  const buyPrice = Number(part?.buy_price);
  const margin = Number(marginValue);
  const fallback = (Number.isFinite(buyPrice) ? buyPrice : 0) * (1 + (Number.isFinite(margin) ? margin : 0) / 100);
  return { value: (usesStockPrice ? retail : fallback).toFixed(2), usesStockPrice };
}

// The search adapters use the supplier's primary credentials (the server syncs
// those from the selected account). Extra/manual accounts alone are not sources.
function hasConfiguredSearchApi(supplier) {
  if (!supplier || supplier.is_active === false) return false;
  const name = String(supplier.name || '').toLowerCase();
  const type = String(supplier.api_type || '').toLowerCase();
  const isUtr = type === 'utr' || /utr|uniq|юнік|юник|унік|уник/.test(name);
  if (isUtr) return Boolean(String(supplier.api_login || '').trim() && supplier.api_password_set);
  const hasKeyedAdapter = type === 'vesna' || /vesna|весна|omega|омега|tehnomir|техномир|bm/.test(name);
  return hasKeyedAdapter && Boolean(supplier.api_key_set);
}

export function getSupplierSearchAvailability(payload) {
  const suppliers = Array.isArray(payload) ? payload : payload?.results;
  if (!Array.isArray(suppliers)) return 'unknown';
  if (suppliers.some(hasConfiguredSearchApi)) return 'configured';
  return payload?.next ? 'unknown' : 'none';
}
