import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/pages/UniversalSearch.jsx', import.meta.url), 'utf8');

test('mobile search result lets the article wrap without clipping the supplier price', () => {
  const card = source.split('<div className="md:hidden flex flex-col gap-4">')[1].split('МОДАЛКА ІНФОРМАЦІЇ')[0];
  assert.match(card, /min-w-0 flex-1 \[overflow-wrap:anywhere\][\s\S]*?\{item.article\}/);
  assert.match(card, /shrink-0 whitespace-nowrap[^"]*">\{currentPrice.toLocaleString\(\)\} ₴/);
  assert.match(card, /whitespace-nowrap[^"]*">\{analogPrice.toLocaleString\(\)\} ₴/);
});

test('add-part preview lets long article and supplier wrap and keeps amount with currency', () => {
  const modal = source.split('{selectedPart && selectedPart.visitContext === rawPartsVisitId && (')[1];
  assert.match(modal, /\[overflow-wrap:anywhere\][\s\S]*?!whitespace-normal[\s\S]*?\{selectedPart.source\}[\s\S]*?\{selectedPart.article\}/);
  assert.match(modal, /flex-wrap justify-between[^"]*border-t[\s\S]*?whitespace-nowrap[^"]*">\{selectedPart.buy_price.toLocaleString\(\)\} ₴/);
  assert.match(modal, /whitespace-nowrap[^"]*">\{orderPartLineTotal\(addToVisitData.sell_price, addToVisitData.quantity\).+>$/m);
});
