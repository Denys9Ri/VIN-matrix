import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { defaultPartSalePrice, getSupplierSearchAvailability, SUPPLIER_SETTINGS_URL } from '../src/utils/partsSearch.js';

test('local stock uses its own configured sale price rather than global markup', () => {
  assert.deepEqual(defaultPartSalePrice({ is_local: true, buy_price: 950, sell_price: '1400.00' }, 20), {
    value: '1400.00', usesStockPrice: true,
  });
  assert.deepEqual(defaultPartSalePrice({ is_local: true, buy_price: 950, sell_price: '900.50' }, 20), {
    value: '900.50', usesStockPrice: true,
  });
});

test('unpriced local stock and supplier offers still use the markup fallback', () => {
  for (const sell_price of [undefined, null, '', 0, '0.00']) {
    assert.deepEqual(defaultPartSalePrice({ is_local: true, buy_price: 950, sell_price }, 20), {
      value: '1140.00', usesStockPrice: false,
    });
  }
  assert.deepEqual(defaultPartSalePrice({ is_local: false, buy_price: 950, sell_price: 1400 }, 20), {
    value: '1140.00', usesStockPrice: false,
  });
});

test('supplier readiness is based on the primary API connection, not manual or inactive accounts', () => {
  assert.equal(getSupplierSearchAvailability([
    { name: 'ТЕСТ · локальний прайс', api_type: 'custom', accounts: [{ is_active: true, is_default: true }] },
    { name: 'Vesna-auto', api_key_set: true, is_active: false },
    { name: 'Юнік Трейд', api_type: 'utr', api_login: 'user', api_password_set: false },
  ]), 'none');
  assert.equal(getSupplierSearchAvailability({ results: [{ name: 'Omega', api_key_set: true }] }), 'configured');
  assert.equal(getSupplierSearchAvailability([{ api_type: 'utr', api_login: 'user', api_password_set: true }]), 'configured');
  assert.equal(getSupplierSearchAvailability({ results: [], next: '/api/suppliers/?page=2' }), 'unknown');
  assert.equal(getSupplierSearchAvailability(undefined), 'unknown');
});

test('search passes the chosen price through and opens the supplier setup tab directly', async () => {
  const src = await readFile(new URL('../src/pages/UniversalSearch.jsx', import.meta.url), 'utf8');
  const inventoryGate = await readFile(new URL('../src/pages/InventoryStage6.jsx', import.meta.url), 'utf8');
  const inventory = await readFile(new URL('../src/pages/Inventory.jsx', import.meta.url), 'utf8');
  assert.match(src, /sell_price: addToVisitData\.sell_price/);
  assert.match(src, /<Link to=\{SUPPLIER_SETTINGS_URL\}/);
  assert.match(src, /role="alert".*\{searchError\}/);
  assert.equal(SUPPLIER_SETTINGS_URL, '/inventory?section=suppliers');
  assert.match(inventoryGate, /params\.get\('section'\) === 'suppliers'/);
  assert.match(inventoryGate, /initialTab=\{supplierDeepLink \? 'suppliers' : 'stock'\}/);
  assert.match(inventory, /useState\(initialTab\)/);
});
