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
  const iPlace = html.indexOf('id="pcPlace"'), iWord = html.indexOf('id="pcWord"'), iBox = html.indexOf('id="pcBox"');
  assert.ok(iPlace < iWord && iWord < iBox, '地域が一番上、次にことば、その下に開閉する区分・分野');
  assert.ok(html.indexOf('id="pcLevels"') > iBox && html.indexOf('id="pcFields"') > iBox, '区分・分野は開閉する枠の中');
});

test('一覧の表示：チェックボックス・未確認バッジ・日付見出し・外部リンクの印を出さない', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(`${__dirname}/../site/public-comment.html`, 'utf8');
  const js = fs.readFileSync(`${__dirname}/../site/js/public-comment-list.js`, 'utf8');
  const css = fs.readFileSync(`${__dirname}/../site/css/style.css`, 'utf8') + fs.readFileSync(`${__dirname}/../site/css/pubcom.css`, 'utf8');
  for (const id of ['pcMine', 'pcOther']) assert.ok(!html.includes(`id="${id}"`) && !js.includes(`$('${id}')`), id);
  // 「対象：未確認」は、対象（意見を出せる人）を確かめていない自治体の案件に出す（2026-12-29：出せる人の範囲の確認済み/未確認を案件ごとに区別するため）
  assert.ok(js.includes('対象：未確認') && !js.includes('NONE}`'), '対象の確認済み/未確認・区分/分野の小文字');
  assert.ok(!/\.pc-table td::before/.test(css), 'スマホのカードに「締切」「案件」のラベル行を出さない');
  assert.ok(!html.includes('国や自治体が、計画や条例などの「案」について、いま意見を募集しているものの一覧です'), 'ページ冒頭の説明文は置かない');
  assert.ok(/<h2 id="pcWordTitle" class="pc-h">題名・機関名のことばで探す<\/h2>/.test(html) && /<h2 id="pcMineTitle" class="pc-h">地域で絞る<\/h2>/.test(html), 'ことばと地域は同じ見出しの形（枠なし）。入力の役割が分かる見出しにする（地域は市区町村・郵便番号、ことばは題名・機関名）');
  assert.ok(/\.pc-tags \.pc-who \{ display: block; flex: 0 1 auto;/.test(css) && !/\.pc-who \{ display: contents/.test(css), 'スマホは機関名の右に「対象」を出す（details に display: contents は使わない）');
  assert.ok(/\.pc-orgline \.pc-who \{ flex: 1 1 9em;/.test(css) && /min-width: 641px\) \{\s*\.pc-orgline \{ flex-direction: column;/.test(css), 'スマホは機関名の右、PC は機関名の下に「対象」を出す');
  assert.ok(!js.includes("createElement('br')") && /pcBreakOrg\(org\)\.join\(' '\)/.test(js), '機関名の区切りは強制改行（br）でなく半角スペース');
  assert.ok(/\.pc-word \{ display: block; width: 100%; box-sizing: border-box;/.test(css), '「ことば」の入力欄は「地域」と同じ幅いっぱい');
  assert.ok(/\.guide \.pc-h \{ margin: 0/.test(css), '地域の絞り込みの見出しの上に空白を作らない');
  assert.ok(!/\.pc-title::after/.test(css), '案件名のうしろに印を付けない');
  assert.ok(/\.pc-badge \{[^}]*padding: 0; border: 0; border-radius: 0; background: none;/.test(css), '「対象」はバッジにせず、ただの文字列（枠・背景・角丸・内側の余白なし）');
  assert.ok(!/\.pc-badge-(open|limit) \{[^}]*(border|background|border-radius)/.test(css), '対象の区別は文字色と太さだけ（枠・背景を付けない）');
  assert.ok(/details\.pc-who \{ border: 0;[^}]*background: none;[^}]*padding: 0;/.test(css), '「対象」の details に、全体の details の外枠・背景・余白を付けない（PC・スマホ共通）');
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

test('全ページ：CSS・JS の指紋（?v=）が最新（直したら node scripts/tools/asset-version.js）', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { files, apply, applyJs, JS_FILES } = require('../scripts/tools/asset-version.js');
  const stale = files().filter((f) => { const h = fs.readFileSync(f, 'utf8'); return apply(h) !== h; })
    .concat(JS_FILES.filter((f) => { const h = fs.readFileSync(f, 'utf8'); return applyJs(h) !== h; }));
  assert.deepStrictEqual(stale.map((f) => path.relative(path.join(__dirname, '..'), f)), [], 'CSS・JS の ?v= が古い、または無い');
  const css = fs.readFileSync(path.join(__dirname, '..', 'site', 'coverage.html'), 'utf8');
  assert.match(css, /href="\/css\/style\.css\?v=[0-9a-f]{8}"/, 'style.css に ?v= が無い');
});

test('ことばの検索：ローマ字（ヘボン式・訓令式）で、かなの語と市区町村・都道府県の読みに当たる', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(`${__dirname}/../site/js/yomi.js`, 'utf8'), ctx);
  const { pcRomaHay, pcTokenHit } = require('../site/js/public-comment-list.js');
  const y = ctx.window.Yomi;
  const hit = (title, yomi, q) => pcTokenHit(title, pcRomaHay(`${title} ${yomi}`, y), q, y);
  assert.ok(hit('こども計画（案）', '', 'kodomo'));
  assert.ok(hit('東京都 新宿区 計画', 'トウキョウト シンジュクク', 'tokyo'));
  assert.ok(hit('東京都 新宿区 計画', 'トウキョウト シンジュクク', 'toukyou'));
  assert.ok(hit('東京都 新宿区 計画', 'トウキョウト シンジュクク', 'sinjuku'));
  assert.ok(hit('東京都 新宿区 計画', 'トウキョウト シンジュクク', 'shinjuku'));
  assert.ok(hit('千葉県 千葉市', 'チバケン チバシ', 'tiba'));
  assert.ok(hit('千葉県 千葉市', 'チバケン チバシ', 'chiba'));
  assert.ok(!hit('千葉県 千葉市', 'チバケン チバシ', 'kodomo'));
  // かな・漢字は従来どおり（ローマ字の読みに頼らない）
  assert.ok(hit('子ども計画', '', '計画') && !hit('子ども計画', '', '条例'));
});

test('スマホの一覧：締切順は日付ごとにまとめ、日付と「あと○日」を1行にする', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(`${__dirname}/../site/js/public-comment-list.js`, 'utf8');
  const css = fs.readFileSync(`${__dirname}/../site/css/style.css`, 'utf8') + fs.readFileSync(`${__dirname}/../site/css/pubcom.css`, 'utf8');
  assert.ok(js.includes("'pc-day'") && js.includes("'pc-dl'"));
  assert.ok(/\.pc-table \.pc-day \{ display: none; \}/.test(css), 'ふつうの画面では日付見出しを隠す');
  assert.ok(/\.pc-grouped \.pc-dl-cell \.pc-dl/.test(css), 'まとめたときはカードの日付を繰り返さない');
});
