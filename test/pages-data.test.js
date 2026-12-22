// common.js は、文面のデータ（PREFS・ASKS・TEMPLATE・MUNICIPALITIES）がないと画面の上に「読み込めませんでした」と出す。
// データを使わないページは <body data-skip-data-check> にする。外し忘れ・付け忘れを見つける
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pages } = require('../scripts/tools/pages.js');

const NEED = [/\/data\/prefs\.js/, /\/asks-(national|local)\.js/, /\/template\.js/, /\/data\/municipalities\.js/];

test('common.js を読むページは、文面のデータをそろえて読むか、data-skip-data-check を付けている', () => {
  for (const { file, html } of pages()) {
    if (!/src="\/js\/common\.js(\?v=[0-9a-f]+)?"/.test(html) || /<body[^>]*data-skip-data-check/.test(html)) continue;
    const miss = NEED.filter((re) => !re.test(html));
    assert.deepStrictEqual(miss, [], `${path.relative(path.join(__dirname, '..'), file)}：足りないデータがある（使わないなら <body data-skip-data-check="1">）`);
  }
});

// id も name もないフォーム部品は、ChromeのDevToolsが「A form field element should have an id or name attribute」と警告する
test('作成画面・ラベル画面・おまかせ画面とそのJSの <input> には、id か name がある', () => {
  const root = path.join(__dirname, '..');
  const fs = require('fs');
  const files = ['templates/make.html', 'templates/labels.html', 'site/omakase.html', 'site/js/wizard.js', 'site/js/shop.js', 'site/js/ai-launch.js', 'site/js/labels.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(/<input\b[^>]*>/g)) {
      if (/type="(hidden|submit|button)"/.test(m[0])) continue;
      assert.ok(/\s(id|name)="/.test(m[0]), `${f}：id も name もない <input> がある：${m[0].slice(0, 80)}`);
    }
  }
});

// PDF の道具は最後の段階で wizard.js が読み込む。作成画面の初期読み込みに入れない
test('作成画面の初期読み込みに、PDF・Word まわりの script がない', () => {
  const lazy = [/\/js\/docxdoc\.js/, /\/js\/pdfdoc\.js/, /\/js\/figs\.js/, /\/js\/postage\.js/, /\/js\/send-memo\.js/];
  const makes = pages().filter(({ html }) => /src="\/js\/wizard\.js(\?v=[0-9a-f]+)?"/.test(html) && /id="wzNowPdf"/.test(html));
  assert.ok(makes.length > 0, '作成画面が見つからない');
  for (const { file, html } of makes) {
    for (const re of lazy) assert.ok(!re.test(html), `${path.relative(path.join(__dirname, '..'), file)}：初期読み込みに ${re.source} がある`);
  }
});

// 宛名ラベル画面は、文面のデータ（asks・template）を使わない。確認・手紙の画面も、使うときに読む
test('宛名ラベル・確認・手紙の初期読み込みに、使うときに読むデータの script がない', () => {
  const fs = require('fs');
  const root = path.join(__dirname, '..');
  const labels = fs.readFileSync(path.join(root, 'templates', 'labels.html'), 'utf8');
  assert.ok(!/\/asks-(national|local)\.js/.test(labels) && !/\/template\.js/.test(labels), 'templates/labels.html：初期読み込みに asks-*.js か template.js がある');
  assert.ok(/<body[^>]*data-skip-data-check/.test(labels), 'templates/labels.html：data-skip-data-check がない');
  // 全国データは宛先を足すとき、図と文房具は画面に近づいたとき、labels.js が読む
  for (const f of ['/data/municipalities.js', '/data/offices.js', '/data/councils.js', '/js/send-figs.js', '/js/shop.js']) assert.ok(!labels.includes(`src="${f}"`), `templates/labels.html：初期読み込みに ${f} がある`);
  const kakunin = fs.readFileSync(path.join(root, 'site', 'kakunin.html'), 'utf8');
  assert.ok(!kakunin.includes('src="/data/tel.js"'), 'site/kakunin.html：初期読み込みに /data/tel.js がある');
  const letter = fs.readFileSync(path.join(root, 'site', 'letter.html'), 'utf8');
  for (const f of ['/data/sites.js', '/data/diet-members.js']) assert.ok(!letter.includes(`src="${f}"`), `site/letter.html：初期読み込みに ${f} がある`);
});

// おまかせ画面は、全国の自治体データ・PDFの道具を、くじを引く・PDFを作るときに omakase.js が読む。初期読み込みに入れない
test('おまかせ画面の初期読み込みに、全国データとPDFの道具の script がない', () => {
  const html = require('fs').readFileSync(path.join(__dirname, '..', 'site', 'omakase.html'), 'utf8');
  const lazy = ['/data/municipalities.js', '/data/offices.js', '/data/sites.js', '/data/councils.js', '/data/sessions.js', '/data/tel.js', '/js/pdfdoc.js', '/js/figs.js', '/js/postage.js', '/js/send-memo.js'];
  for (const f of lazy) assert.ok(!html.includes(`src="${f}"`), `site/omakase.html：初期読み込みに ${f} がある`);
});
