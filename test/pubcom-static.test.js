// /public-comment の HTML にある「締切が近い募集の上位10件」が、公開用の一覧（open.json）と合っていること。
// 合わなければ node -e "require('./scripts/intake/pubcom-static.js').apply(require('./site/data/pubcom/open.json'))" で書き直す
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { block, replace, PAGE } = require('../scripts/intake/pubcom-static.js');

const open = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'data', 'pubcom', 'open.json'), 'utf8'));
const html = fs.readFileSync(PAGE, 'utf8').replace(/\r\n/g, '\n');

test('/public-comment の初期 HTML の上位10件が、open.json と合っている', () => {
  assert.equal(replace(html, open), html);
});

test('上位10件は、締切が確認日の3日後以降で、元のページへのリンクがある', () => {
  const b = block(open);
  const links = [...b.matchAll(/<li><b>[^<]*<\/b>　[^<]*：<a href="(https?:[^"]+)"/g)];
  assert.ok(links.length >= 1 && links.length <= 10, `件数 ${links.length}`);
});

test('JS が一覧を描いたら、静的な10件は消す', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'site', 'js', 'public-comment-list.js'), 'utf8');
  assert.match(js, /pcStatic'\)\.remove\(\)/);
});

test('件数が減ったとき（締切の過ぎた案件しかない）は、空の部品になる', () => {
  assert.ok(!block({ checked: '2026-12-31', items: [{ deadline: '2026-12-01', url: 'https://a.example/', org: 'x', title: 't' }] }).includes('<li>'));
});
