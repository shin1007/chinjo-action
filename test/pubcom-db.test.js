// 意見募集の案件の台帳（scripts/intake/pubcom-db.js・pubcom-egov.js）のテスト。ネットワークには出ない。実行：npm test
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../scripts/intake/pubcom-db.js');
const { cleanAgency } = require('../scripts/intake/pubcom-egov.js');

const NOW = '2026-12-09';
const mk = (o) => ({ source: 'local-page', level: '市区町村', pref: '三重県', org: '三重県 熊野市', org_id: '三重県/熊野市', title: '熊野市都市マスタープラン（改定素案）', url: 'https://example.lg.jp/a', deadline: '2026-12-20', first_seen: '2026-12-01', ...o });

test('classify：募集中・終了・除外（理由つき）に分ける', () => {
  const items = [
    mk({ id: 'a' }),
    mk({ id: 'b', url: 'https://example.lg.jp/b', title: '別の案件（案）', deadline: '2026-12-01' }),
    mk({ id: 'c', url: 'https://example.lg.jp/c', title: 'パブリックコメント一覧' }),
    mk({ id: 'd', url: 'https://example.lg.jp/d', title: '【予告】第10期計画（素案）' }),
    mk({ id: 'e', url: 'https://example.lg.jp/e', title: '遠い締切の案件（案）', deadline: '2028-04-01' }),
    mk({ id: 'f', url: 'https://example.lg.jp/f', first_seen: '2026-12-02' }), // 同じ機関・同じ題名（URL だけ違う）
    mk({ id: 'g', url: 'javascript:alert(1)', title: '悪いリンク（案）' }),
    mk({ id: 'h', url: 'https://example.lg.jp/h', title: '締切が読めない案件（案）', deadline: '' }),
    mk({ id: 'i', url: 'https://example.lg.jp/i', title: '2026年度 パブリックコメント' }),
    mk({ id: 'j', url: 'https://example.lg.jp/j', title: '熊野市のパブリックコメント' }),
  ];
  db.classify(items, NOW);
  const s = Object.fromEntries(items.map((i) => [i.id, i.reason ? `${i.status}:${i.reason}` : i.status]));
  assert.deepStrictEqual(s, { a: 'open', b: 'closed', c: 'excluded:generic-title', d: 'excluded:not-yet-open', e: 'excluded:far-deadline', f: 'excluded:duplicate', g: 'excluded:bad-url-or-title', h: 'excluded:no-deadline', i: 'excluded:generic-title', j: 'excluded:generic-title' });
});

test('upsert：同じ URL は1件にまとまり、first_seen は変わらず last_seen が進む', () => {
  const items = [];
  db.upsert(items, { source: 'egov', level: '国', pref: '', org: '金融庁', title: 'X（案）', url: 'https://e.go.jp/1', deadline: '2026-12-20' }, '2026-12-01');
  db.upsert(items, { source: 'egov', level: '国', pref: '', org: '金融庁', title: 'X（案）', url: 'https://e.go.jp/1', deadline: '2026-12-25' }, '2026-12-08');
  assert.strictEqual(items.length, 1);
  assert.deepStrictEqual([items[0].first_seen, items[0].last_seen, items[0].deadline], ['2026-12-01', '2026-12-08', '2026-12-25']);
  assert.throws(() => db.upsert(items, { source: 'egov', level: '会社', org: 'x', title: 'x', url: 'https://e.go.jp/2' }), /level/);
});

test('buildOpen：公開用は募集中だけ、締切順。自治体ごとの形（旧 pubcom-open.json）も作る', () => {
  const items = db.classify([
    mk({ id: 'a', deadline: '2026-12-25' }),
    mk({ id: 'b', url: 'https://example.lg.jp/b', title: '終わった案件（案）', deadline: '2026-12-01' }),
    { id: 'c', source: 'egov', level: '国', pref: '', org: '金融庁', title: '国の案件（案）', url: 'https://e.go.jp/1', deadline: '2026-12-10', first_seen: NOW },
  ], NOW);
  const { open, byOrg } = db.buildOpen(items, NOW);
  assert.deepStrictEqual(open.items.map((i) => i.level), ['国', '市区町村']);
  assert.deepStrictEqual(Object.keys(byOrg.items), ['三重県/熊野市']);
  assert.ok(!('status' in open.items[0]) && !('id' in open.items[0]));
});

test('cleanAgency：問合せ先から電話番号を取る', () => {
  assert.strictEqual(cleanAgency('金融庁 Tel：03-3506-6000（代表） 銀行・証券監督局'), '金融庁');
  assert.strictEqual(cleanAgency('厚生労働省健康・生活衛生局感染症対策部感染症対策課 03-5253-1111 内線8055'), '厚生労働省健康・生活衛生局感染症対策部感染症対策課');
  assert.strictEqual(cleanAgency('消費者庁 食品衛生基準審査課 電話：03-3507-9351'), '消費者庁 食品衛生基準審査課');
  assert.strictEqual(cleanAgency(''), '国の省庁');
  assert.strictEqual(cleanAgency('国土交通省 表示ページ 1 2 3 152 / 152 このサイトについて ご利用にあたって Copyright &copy; Digital Agency All Rights Reserved. ページトップ'), '国土交通省');
  assert.strictEqual(cleanAgency('デジタル庁デジタル社会共通機能グループ（TEL）'), 'デジタル庁デジタル社会共通機能グループ');
});

test('tag：題名とカテゴリから、分野（複数可）と種類（1つ）を付ける', () => {
  const t = db.tags.tag;
  assert.deepStrictEqual(t({ title: '東久留米市こども計画（素案）へのパブリックコメント' }), { field: ['子ども・教育'], type: '計画・方針' });
  assert.deepStrictEqual(t({ title: '鯖江市水道事業 水道料金改定（案）に対する意見募集' }), { field: ['行財政・DX・料金'], type: '料金・施設・事業' });
  assert.deepStrictEqual(t({ title: '矢板市ケアラー支援条例に係るパブリックコメント募集について' }), { field: ['高齢者・介護'], type: '条例・法令の案' });
  assert.deepStrictEqual(t({ title: '食品衛生法施行規則の一部を改正する省令案に関する御意見の募集について', kind: '厚生' }).type, '条例・法令の案');
  assert.ok(t({ title: '食品衛生法施行規則の一部を改正する省令案', kind: '厚生' }).field.includes('健康・医療'));
  assert.ok(t({ title: '外国人の土地取得に関する意見募集' }).field.includes('外国人・国籍・安全保障'));
  assert.ok(t({ title: '共同親権に関する民法の改正（案）' }).field.includes('司法・法制度'));
  // 福祉の3分野：高齢者・障がいは分け、どちらでもない福祉は地域福祉・生活支援
  assert.deepStrictEqual(t({ title: '第10期高齢者福祉計画・介護保険事業計画（案）' }).field, ['高齢者・介護']);
  assert.deepStrictEqual(t({ title: '第8期障害福祉計画・第4期障害児福祉計画（素案）' }).field, ['障がい者福祉']);
  assert.deepStrictEqual(t({ title: '第4期地域福祉計画（案）' }).field, ['地域福祉・生活支援']);
  assert.deepStrictEqual(t({ title: '港区地域保健福祉計画（素案）についてのご意見募集' }).field, ['地域福祉・生活支援', '健康・医療']);
  assert.deepStrictEqual(t({ title: '手話言語条例（案）に関する意見募集' }).field, ['障がい者福祉']);
  // 長寿命化は高齢者ではない／ヤングケアラーは子ども／担当部署（保健福祉部）の語は使わない
  assert.ok(!t({ title: '市営住宅等長寿命化計画（素案）' }).field.includes('高齢者・介護'));
  assert.deepStrictEqual(t({ title: 'ヤングケアラー支援計画（案）' }).field, ['子ども・教育']);
  assert.ok(!t({ title: '北海道医療計画（中間見直し）素案に係る道民意見の募集について 保健福祉部地域医療課' }).field.some((f) => /福祉|介護/.test(f)));
  assert.deepStrictEqual(t({ title: '全く分類できない題名' }), { field: [], type: 'その他' });
  // 介護保険は「保険」でも産業・金融にはしない／教育振興は産業にはしない
  assert.ok(!t({ title: '第10期介護保険事業計画（案）' }).field.includes('産業・農林水産・観光'));
  assert.ok(!t({ title: '第4期教育振興基本計画（素案）' }).field.includes('産業・農林水産・観光'));
});

test('台帳 site/data/pubcom/items.jsonl：id は URL と対応し重ならず、区分・出どころ・状態が決まった値', () => {
  const items = db.load();
  assert.ok(items.length > 0);
  const ids = new Set();
  for (const i of items) {
    assert.ok(Array.isArray(i.field) && i.field.every((f) => db.tags.FIELD_NAMES.includes(f)), `field：${i.id}`);
    assert.ok(db.tags.TYPE_NAMES.includes(i.type), `type：${i.id}`);
    assert.strictEqual(i.id, db.makeId(i.url), i.url);
    assert.ok(!ids.has(i.id), `id が重なっている：${i.url}`);
    ids.add(i.id);
    assert.ok(db.LEVELS.includes(i.level) && db.SOURCES.includes(i.source), i.id);
    assert.ok(['open', 'closed', 'excluded'].includes(i.status), i.id);
    assert.ok(i.first_seen && i.last_seen, i.id);
  }
});

test('公開用 site/data/pubcom/open.json：台帳の状態を作り直しても、募集中の案件の URL が変わらない（export し忘れを見つける）', () => {
  const open = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site/data/pubcom/open.json'), 'utf8'));
  // 日付で状態が変わるので、open.json を作った日に合わせて判定する
  const { open: rebuilt } = db.buildOpen(db.classify(db.load(), open.checked), open.checked);
  assert.deepStrictEqual(rebuilt.items.map((i) => i.url), open.items.map((i) => i.url), 'node scripts/intake/pubcom-db.js export を実行してください');
});

test('公開用 open.json：絞り込みの選択肢を持ち、案件には分野と種類がある', () => {
  const open = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site/data/pubcom/open.json'), 'utf8'));
  assert.deepStrictEqual(open.fields, db.tags.FIELD_NAMES);
  assert.deepStrictEqual(open.types, db.tags.TYPE_NAMES);
  for (const i of open.items) {
    assert.ok(Array.isArray(i.field) && i.field.every((f) => open.fields.includes(f)), i.url);
    assert.ok(open.types.includes(i.type), i.url);
  }
});

test('公開用 open.json：分野が1つも付かない案件は、募集中の全件の2%未満（規則の抜けが増えたら気づく）', () => {
  const open = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site/data/pubcom/open.json'), 'utf8'));
  const none = open.items.filter((i) => !i.field.length).length;
  assert.ok(none / open.items.length < 0.02, `分野なしが ${none}/${open.items.length} 件。題名を見て scripts/intake/pubcom-tags.js に語を足してください`);
});

test('広域連合：機関名・表から都道府県を割り当て、「その他」から「都道府県」へ移す', () => {
  assert.deepStrictEqual(db.kouikiPrefs('茨城県後期高齢者医療広域連合'), ['茨城県']);
  assert.deepStrictEqual(db.kouikiPrefs('北海道後期高齢者医療広域連合'), ['北海道']);
  assert.deepStrictEqual(db.kouikiPrefs('東京都後期高齢者医療広域連合'), ['東京都']);
  assert.deepStrictEqual(db.kouikiPrefs('後志広域連合'), ['北海道']);
  assert.deepStrictEqual(db.kouikiPrefs('関西広域連合'), ['滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '徳島県']);
  assert.deepStrictEqual(db.kouikiPrefs('情報処理推進機構'), []);
  assert.deepStrictEqual(db.kouikiPrefs('東京都立大学広域連合'), ['東京都']); // 名前が都道府県で始まれば、その都道府県
  // 台帳にある広域連合は、すべて割り当てられる（割り当てられない広域連合を取り込み元に足したら、表に足す）
  const src = JSON.parse(fs.readFileSync(path.join(__dirname, '../scripts/intake/pubcom-other-sources.json'), 'utf8'));
  for (const s of src.filter((x) => /広域連合/.test(x.org))) assert.ok(db.kouikiPrefs(s.org).length, `${s.org} に都道府県がない`);

  const ex = (o) => mk({ source: 'other-page', level: 'その他', pref: '', org_id: undefined, ...o });
  const items = [
    ex({ id: 'k1', org: '茨城県後期高齢者医療広域連合', url: 'https://example.jp/k1', title: '保険料率の改定（案）' }),
    ex({ id: 'k2', org: '関西広域連合', url: 'https://example.jp/k2', title: '広域計画（案）' }),
    ex({ id: 'k3', org: '情報処理推進機構', url: 'https://example.jp/k3', title: '指針（案）' }),
  ];
  db.classify(items, NOW);
  db.classify(items, NOW); // 2回かけても同じ
  const [k1, k2, k3] = items;
  assert.deepStrictEqual([k1.level, k1.pref, k1.prefs], ['都道府県', '茨城県', undefined]);
  assert.deepStrictEqual([k2.level, k2.pref, k2.prefs.length], ['都道府県', '滋賀県', 8]);
  assert.deepStrictEqual([k3.level, k3.pref], ['その他', '']);
  const out = db.buildOpen(items, NOW).open.items;
  assert.strictEqual(out.find((i) => i.org === '関西広域連合').prefs.length, 8);
  assert.strictEqual(out.find((i) => i.org === '茨城県後期高齢者医療広域連合').prefs, undefined);
});

test('buildCounts：トップの地域入力用の軽い一覧が、open.json の件数と合う（国・県・市区町村）', () => {
  const list = [
    { level: '国', pref: '', org: '金融庁', deadline: '2026-12-20' },
    { level: 'その他', pref: '', org: '機構', deadline: '2026-12-19' },
    { level: '都道府県', pref: '高知県', org: '高知県', deadline: '2026-12-25' },
    { level: '都道府県', pref: '三重県', prefs: ['三重県', '愛知県'], org: '広域', deadline: '2026-12-22' },
    { level: '市区町村', pref: '三重県', org: '三重県 熊野市', deadline: '2026-12-21' },
  ];
  const c = db.buildCounts(list, NOW);
  assert.deepStrictEqual(c, { checked: NOW, nat: ['2026-12-20'], oth: ['2026-12-19'], pref: { 高知県: ['2026-12-25'], 三重県: ['2026-12-22'], 愛知県: ['2026-12-22'] }, muni: { 三重県: { 熊野市: ['2026-12-21'] } } });
  const open = JSON.parse(fs.readFileSync(db.OPEN, 'utf8'));
  const disk = JSON.parse(fs.readFileSync(db.COUNTS, 'utf8'));
  assert.deepStrictEqual(disk, db.buildCounts(open.items, open.checked), 'site/data/pubcom/counts.json が open.json と合っていない（node scripts/intake/pubcom-db.js export）');
});
