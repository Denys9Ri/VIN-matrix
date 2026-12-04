import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '../src/components/crm/AcceptanceActDocumentPanel.jsx'), 'utf8');

test('acceptance act has one set of four document actions', () => {
  assert.match(source, /Переглянути/);
  assert.match(source, />Друк</);
  assert.match(source, /Завантажити акт/);
  assert.match(source, /Поділитися актом/);
  assert.match(source, /onClick=\{\(\) => exportHtml\(false\)\}/);
  assert.match(source, /onClick=\{\(\) => exportHtml\(true\)\}/);
  assert.doesNotMatch(source, /Резервний формат|Завантажити PDF|Поділитися PDF|\?download=pdf/);
});

test('download and share use the same canonical standalone HTML', () => {
  assert.match(source, /\?download=html/);
  assert.match(source, /const blob = await prepareHtml\(\)/);
  assert.match(source, /downloadBlob\(blob, htmlFilename\)/);
  assert.match(source, /new File\(\[blob\], htmlFilename, \{ type: 'text\/html' \}\)/);
  assert.match(source, /Akt-pryimannia-\$\{visitId \|\| 'auto'\}\.html/);
  assert.match(source, /navigator\.canShare/);
  assert.match(source, /navigator\.share/);
  assert.match(source, /files: \[file\]/);
  assert.match(source, /AbortError/);
  assert.match(source, /Прикріпіть HTML-файл/);
  assert.doesNotMatch(source, /html2pdf|html2canvas|application\/pdf/);
});

test('browser print remains the explicit PDF route and terms are saved before export', () => {
  assert.match(source, /\?print=1/);
  assert.match(source, /Зберегти як PDF/);
  assert.match(source, /dirty && canEdit && !effectiveLocked/);
  assert.match(source, /await saveTerms\(\{ silent: true \}\)/);
});
