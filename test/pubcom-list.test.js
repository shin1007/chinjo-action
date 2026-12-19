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

test('一覧の絞り込み：統合・削除した部品が残っていない', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(`${__dirname}/../site/public-comment.html`, 'utf8');
  const js = fs.readFileSync(`${__dirname}/../site/js/public-comment-list.js`, 'utf8');
  for (const id of ['pcPref', 'pcJump', 'pcTypes']) {
    assert.ok(!html.includes(`id="${id}"`) && !js.includes(`$('${id}')`), id);
  }
  assert.ok(html.indexOf('id="pcReset"') < html.indexOf('id="pcSort"') && html.indexOf('id="pcSort"') - html.indexOf('id="pcReset"') < 400, '並び順は条件解除の隣');
  assert.ok(html.includes('id="pcPlace"') && !/<details[^>]*id="pcMineBox"/.test(html), '地域の絞り込みは最初から表示');
  assert.ok(js.includes('mountSearch'));
});

test('一覧の表示：チェックボックス・未確認バッジ・日付見出し・外部リンクの印を出さない', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(`${__dirname}/../site/public-comment.html`, 'utf8');
  const js = fs.readFileSync(`${__dirname}/../site/js/public-comment-list.js`, 'utf8');
  const css = fs.readFileSync(`${__dirname}/../site/css/style.css`, 'utf8');
  for (const id of ['pcMine', 'pcOther']) assert.ok(!html.includes(`id="${id}"`) && !js.includes(`$('${id}')`), id);
  assert.ok(!js.includes('対象：未確認') && !js.includes("'pc-day'") && !js.includes('NONE}`'), '未確認・日付見出し・区分/分野の小文字');
  assert.ok(!/\.pc-title::after/.test(css), '案件名のうしろに印を付けない');
  assert.ok(/\.pc-badge-limit \{ border-color: transparent/.test(css), '制限ありの枠線は出さない');
});

test('MyPlace.candidates：漢字・かな・県名つきで候補が出る', () => {
  global.window = {};
  require('../site/data/municipalities.js');
  require('../site/data/kana.js');
  const vm = require('node:vm');
  const src = require('node:fs').readFileSync(`${__dirname}/../site/js/my-place.js`, 'utf8');
  const w = global.window;
  vm.runInNewContext(src, { window: w, document: {}, localStorage: {}, fetch: () => {}, String, Object, JSON });
  const c = w.MyPlace.candidates;
  assert.ok(c('新宿').some((x) => x.pref === '東京都' && x.muni === '新宿区'));
  assert.ok(c('しんじゅく').some((x) => x.muni === '新宿区'), 'ひらがな');
  assert.ok(c('シンジュク').some((x) => x.muni === '新宿区'), 'カタカナ');
  assert.ok(c('東京都新宿').some((x) => x.muni === '新宿区'), '県名つき');
  assert.ok(c('愛知').some((x) => x.pref === '愛知県' && x.muni === ''), '都道府県');
  assert.strictEqual(c('').length, 0);
  delete global.window;
});

// 2026-12-20 の不具合：HTML だけ新しく、キャッシュされた古い JS が動いて、地域の入力欄・区分・分野のチェックボックスが出なかった
test('/public-comment：JS が使う要素の id が、HTML にすべてある', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const site = path.join(__dirname, '..', 'site');
  const html = fs.readFileSync(path.join(site, 'public-comment.html'), 'utf8');
  const js = fs.readFileSync(path.join(site, 'js', 'public-comment-list.js'), 'utf8');
  const ids = new Set([...js.matchAll(/\$\('([A-Za-z][\w-]*)'\)/g)].map((m) => m[1]));
  assert.ok(ids.size > 10, 'id を読み取れていない');
  const missing = [...ids].filter((id) => !html.includes(`id="${id}"`));
  assert.deepStrictEqual(missing, [], `HTML に無い id：${missing.join(', ')}`);
});

test('/public-comment：JS の指紋（?v=）が最新（直したら node scripts/tools/asset-version.js）', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { PAGES, apply } = require('../scripts/tools/asset-version.js');
  for (const page of Object.keys(PAGES)) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'site', page), 'utf8');
    assert.strictEqual(apply(page, html), html, `${page} の JS の ?v= が古い`);
    for (const src of PAGES[page]) assert.match(html, new RegExp(`src="${src.replace(/[./]/g, '\\$&')}\\?v=[0-9a-f]{8}"`), `${src} に ?v= が無い`);
  }
});
