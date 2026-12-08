const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { collect, searchIndex } = require('../scripts/data/export-ai');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');

test('AI連携用データが全テーマと全資料を含む', () => {
  const actual = JSON.parse(fs.readFileSync(path.join(ROOT, 'ai', 'petitions.json'), 'utf8'));
  const fresh = collect();
  assert.strictEqual(JSON.stringify(actual.themes), JSON.stringify(fresh.themes));
  assert.strictEqual(JSON.stringify(actual.sources), JSON.stringify(fresh.sources));
});

test('項目の参考資料IDが一次資料索引に存在する', () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'ai', 'petitions.json'), 'utf8'));
  const ids = new Set(data.sources.map((s) => s.id));
  for (const theme of data.themes) {
    for (const item of theme.items) {
      for (const ref of item.references) {
        if (ref.sourceId) assert.ok(ids.has(ref.sourceId), `${item.id}: ${ref.sourceId}`);
      }
    }
  }
});

test('トップの検索用の一覧が最新', () => {
  // Windows で取り出すと改行が CRLF になるので、そろえて比べる
  const actual = fs.readFileSync(path.join(SITE, 'js/search-index.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.strictEqual(actual, searchIndex(collect()));
});

test('検索の言い換えの語が、ある項目を指している', () => {
  const words = require('../scripts/data/search-words');
  const ids = new Set(collect().themes.flatMap((t) => t.items.map((a) => `${t.id}/${a.id}`)));
  for (const k of Object.keys(words)) assert.ok(ids.has(k), k);
});
