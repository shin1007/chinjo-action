// common.js は、文面のデータ（PREFS・ASKS・TEMPLATE・MUNICIPALITIES）がないと画面の上に「読み込めませんでした」と出す。
// データを使わないページは <body data-skip-data-check> にする。外し忘れ・付け忘れを見つける
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pages } = require('../scripts/tools/pages.js');

const NEED = [/\/data\/prefs\.js/, /\/asks-(national|local)\.js/, /\/template\.js/, /\/data\/municipalities\.js/];

test('common.js を読むページは、文面のデータをそろえて読むか、data-skip-data-check を付けている', () => {
  for (const { file, html } of pages()) {
    if (!/src="\/js\/common\.js"/.test(html) || /<body[^>]*data-skip-data-check/.test(html)) continue;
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
