import test from 'node:test';
import assert from 'node:assert/strict';
import { getPartsVisitId, visitPartsReturnUrl, visitPartsSearchUrl } from '../src/utils/visitPartsSearch.js';

test('search and return URLs link to exactly the same existing visit ID', () => {
  const search = new URL(visitPartsSearchUrl(37), 'https://example.test');
  const back = new URL(visitPartsReturnUrl(search.searchParams.get('partsVisit')), search);
  assert.equal(search.pathname, '/search');
  assert.equal(back.pathname, '/visits');
  assert.equal(back.searchParams.get('partsVisit'), '37');
});

test('rejects empty, invalid, and ambiguous linked visit IDs', () => {
  for (const input of [undefined, '', '0', '-1', '3.0', '08', '1e3', '40/../../settings', '5&visit=6', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(getPartsVisitId(input), '', String(input));
    assert.equal(visitPartsSearchUrl(input), '');
    assert.equal(visitPartsReturnUrl(input), '');
  }
});
