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
