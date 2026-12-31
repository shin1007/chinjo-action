// 都道府県別のページ（/area/<都道府県>）が、受け付け方のデータ（intake/chinjo.jsonl）から作った内容と合っていること
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const area = require('../scripts/tools/area.js');

test('47都道府県のページと入口ができていて、データと合っている', () => {
  assert.equal(area.PREFS.length, 47);
  assert.deepEqual(area.stale(), [], 'node scripts/tools/area.js で作り直す');
});

test('どのページにも、議会ごとの公式案内へのリンクの表がある', () => {
  for (const slug of Object.values(area.SLUGS)) {
    const h = fs.readFileSync(path.join(__dirname, '..', 'site', 'area', `${slug}.html`), 'utf8');
    assert.match(h, /<table class="compare">/);
    assert.match(h, /<a href="https?:[^"]+" target="_blank" rel="noopener">[^<]*議会<\/a>/);
  }
});
