// トップの地域入力で、カードに出す文（site/js/top-region.js の chinjoLines・yoboLines）の言い分けが崩れていないか
const test = require('node:test');
const assert = require('node:assert');
const { chinjoLines, yoboLines, pubcomLines, letterLines } = require('../site/js/top-region.js');

test('機械で読み取っただけの値（auto）は出さない', () => {
  const d = { mail: ['review'], hand: ['review'], auto: ['mail', 'hand'] };
  assert.deepStrictEqual(chinjoLines(d, false), ['郵送・持参の扱いは、まだ調べていません。']);
});

test('郵送と持参が同じ扱いなら1行にまとめる', () => {
  assert.deepStrictEqual(chinjoLines({ mail: ['review'], hand: ['review'] }, false), ['郵送・持参で出せます。議会で話し合われます（審査）。']);
});

test('議長預かりは「話し合われない」が基本だと伝える', () => {
  const [t] = chinjoLines({ mail: ['chair_hold'], hand: ['chair_hold'] }, false);
  assert.match(t, /原則として議会では話し合われず/);
  assert.doesNotMatch(t, /議長が決めます/);
});

test('配付だけは「原則」と断る', () => {
  assert.match(chinjoLines({ mail: ['distribute'], hand: ['distribute'] }, false)[0], /原則として議員に配られるだけ/);
});

test('片方だけ欠けているときは、unk があっても「調べましたが」と言わない', () => {
  const lines = chinjoLines({ mail: ['accept'] }, true);
  assert.ok(lines.some((t) => t.startsWith('持参の扱いは、このサイトではまだ確かめられていません')));
  assert.ok(!lines.some((t) => t.includes('調べましたが')));
});

test('両方とも欠けているとき：unk なら「調べましたが確かめられず」、なければ「まだ調べていません」', () => {
  assert.match(chinjoLines(undefined, true)[0], /調べましたが/);
  assert.match(chinjoLines(undefined, false)[0], /まだ調べていません/);
});

test('要望：フォームだけ分かっているとき、回答の有無は「まだ確かめられていません」', () => {
  const lines = yoboLines({ form: ['accept', 'no'] }, true);
  assert.strictEqual(lines[0], 'フォームから出せます。');
  assert.ok(lines.some((t) => t.startsWith('回答の有無は、このサイトではまだ確かめられていません')));
  assert.ok(!lines.some((t) => t.includes('調べましたが')));
});

test('要望：回答ありは条件つきの言い方にする', () => {
  assert.ok(yoboLines({ form: ['accept'], reply: 'yes' }, false).some((t) => t.includes('条件は、各自治体の案内')));
});

test('要望：フォームも回答も欠けているとき、回答の有無まで「調べた」とは言わない', () => {
  const lines = yoboLines(undefined, true);
  assert.match(lines[0], /^フォームの有無は、調べましたが/);
  assert.match(lines[1], /^回答の有無は、このサイトではまだ確かめられていません/);
  assert.deepStrictEqual(yoboLines(undefined, false), ['フォームの有無は、まだ調べていません。', '回答の有無は、このサイトではまだ確かめられていません。']);
});

const C = { checked: '2026-12-27', nat: ['2026-12-20', '2026-12-30', '2027-01-10'], pref: { 北海道: ['2026-12-29'] }, muni: { 北海道: { 札幌市: ['2026-12-28', '2026-12-31'], 室蘭市: ['2026-12-01'] } } };
const P = { pref: '北海道', today: '2026-12-28' };

test('パブコメ：締切が今日以降の件数だけ数え、ほかに国・県の分を添える', () => {
  const t = pubcomLines(C, { ...P, muni: '札幌市', name: '札幌市' });
  assert.strictEqual(t[0], '札幌市の募集が2件あります。');
  assert.strictEqual(t[1], 'ほかに、国の募集2件、北海道の募集1件があります。');
  assert.match(t[2], /12月27日に確認した分です。このサイトで見つけた分だけで/);
});

test('パブコメ：0件のときは、見つかっていないと言い、国・県の募集があることを添える', () => {
  const t = pubcomLines(C, { ...P, muni: '室蘭市', name: '室蘭市' });
  assert.match(t[0], /室蘭市の募集は、このサイトでは、いまは見つかっていません/);
  assert.match(t[1], /国や都道府県の募集はあります：国の募集2件、北海道の募集1件/);
});

test('パブコメ：国も県もなければ、0件と言うだけ。都道府県だけなら県・県内・国の件数', () => {
  assert.strictEqual(pubcomLines({ checked: '2026-12-27', nat: [], pref: {}, muni: {} }, { ...P, muni: '札幌市', name: '札幌市' }).length, 2);
  assert.match(pubcomLines(C, { ...P, muni: '' })[0], /北海道の募集1件、道内の市区町村の募集2件、国の募集2件/);
});

test('パブコメ：読み込めなかったときは、件数を言わない', () => {
  assert.match(pubcomLines(null, { ...P, muni: '札幌市', name: '札幌市' })[0], /読み込めませんでした/);
});

test('議員名簿：見つかっている・探したが見つかっていない（調査中）・まだ探していない を言い分ける', () => {
  assert.match(letterLines(1, '札幌市')[0], /公式ページは、見つかっています/);
  assert.match(letterLines(0, '札幌市')[0], /まだ見つけられていません（調査中）/);
  assert.match(letterLines(undefined, '札幌市')[0], /まだ探していません/);
});

test('パブコメ：国とその他（独立行政法人など）は分けて数える', () => {
  const C = { checked: '2026-12-20', nat: ['2027-01-10'], oth: ['2027-01-10', '2027-01-11'], pref: {}, muni: {} };
  assert.match(pubcomLines(C, { pref: '東京都', muni: '', today: '2026-12-28', name: '東京都' })[0], /国の募集1件、独立行政法人などの募集2件/);
});

test('要約の1行：確かめた値だけで、陳情・要望書・パブコメを言う', () => {
  const { summaryLine } = require('../site/js/top-region.js');
  const cnt = { nat: ['2026-12-31', '2020-01-01'], muni: { 東京都: { 新宿区: ['2027-01-10'] } } };
  const t = summaryLine({ name: '新宿区', chinjo: { mail: ['review'], hand: ['review'] }, yobo: { form: ['accept'] }, cnt, pref: '東京都', muni: '新宿区', today: '2026-12-31' });
  assert.strictEqual(t, '新宿区の場合：陳情は郵送・持参で出せます。要望書はフォームから出せます。パブコメは、新宿区1件・国1件が募集中。');
});

test('要約の1行：auto だけの値は「まだ確かめられていません」、配付だけは話し合われないと断る', () => {
  const { summaryLine } = require('../site/js/top-region.js');
  const a = summaryLine({ name: 'A市', chinjo: { mail: ['review'], hand: ['review'], auto: ['mail', 'hand'] }, yobo: null, pref: '東京都', muni: 'A市' });
  assert.match(a, /陳情の扱いは、まだ確かめられていません/);
  assert.match(a, /要望書のフォームの有無は、まだ確かめられていません/);
  assert.doesNotMatch(a, /パブコメ/);
  assert.match(summaryLine({ name: 'B市', chinjo: { mail: ['distribute'], hand: ['distribute'] }, pref: '東京都', muni: 'B市' }), /陳情は郵送・持参で出せます（原則として議会では話し合われません）/);
});
