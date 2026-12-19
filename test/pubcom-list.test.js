// /public-comment の台帳：重複除去と分類の規則のテスト。ネットワークには出ない。実行：npm test
const test = require('node:test');
const assert = require('node:assert');
const db = require('../scripts/intake/pubcom-db.js');
const tags = require('../scripts/intake/pubcom-tags.js');

test('全角半角・空白・別ウインドウの違いは同じ案件として1件にする', () => {
  const mk = (id, title, url) => ({ id, level: '市区町村', org: '沖縄県 竹富町', title, url, deadline: '2026-12-25', first_seen: '2026-12-01' });
  const items = db.classify([
    mk('a', '募集について【第１１次高齢者保健福祉計画】', 'https://example.jp/sp/x/'),
    mk('b', '募集について【第11次高齢者保健福祉計画】（別ウインドウで開く）', 'https://example.jp/x/'),
  ], '2026-12-19');
  const open = items.filter((i) => i.status === 'open');
  assert.strictEqual(open.length, 1);
  assert.strictEqual(open[0].url, 'https://example.jp/x/', 'スマホ用 /sp/ の URL でなく、ふつうの URL を残す');
});

test('「計画」の題名は、料金の語がなければ計画・方針', () => {
  for (const t of ['空家等対策計画（案）', '一般廃棄物処理基本計画（案）', 'マンション管理適正化推進計画（案）', '文化施設整備計画（案）']) {
    assert.strictEqual(tags.tag({ title: t }).type, '計画・方針', t);
  }
  assert.strictEqual(tags.tag({ title: '水道料金改定（案）' }).type, '料金・施設・事業');
  assert.strictEqual(tags.tag({ title: '使用料に関する計画（案）' }).type, '料金・施設・事業');
});

test('機関名の区切り：語の切れ目で最大2回、短い名前・空白のある名前は区切らない', () => {
  const { pcBreakOrg: b } = require('../site/js/public-comment-list.js');
  assert.deepStrictEqual(b('情報処理推進機構'), ['情報処理', '推進機構']);
  assert.deepStrictEqual(b('医薬品医療機器総合機構'), ['医薬品医療機器', '総合機構']);
  assert.deepStrictEqual(b('農業者年金基金'), ['農業者', '年金基金']);
  assert.deepStrictEqual(b('茨城県後期高齢者医療広域連合'), ['茨城県', '後期高齢者医療', '広域連合']);
  assert.deepStrictEqual(b('鹿児島県 鹿児島市'), ['鹿児島県', '鹿児島市']);
  for (const s of ['環境省', '茨城県', '沖縄県 竹富町', '国土交通省 表示ページ 1 2 3', '']) assert.deepStrictEqual(b(s), [s], s);
  for (const s of ['北海道札幌市広域連合推進機構', '愛知県後期高齢者医療広域連合']) {
    const r = b(s);
    assert.ok(r.length <= 3, s);
    assert.strictEqual(r.join(''), s, '文字は増減しない');
  }
});
