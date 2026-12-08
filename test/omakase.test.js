// おまかせ（omakase.html）で使うデータが、くじを引けるだけそろっているかを確かめる。
// 実行：npm test（Node 20 以上）
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = path.join(__dirname, '..', 'site');
const THEMES = ['kodomo', 'dansei', 'nihonjin', 'shiho', 'kenko', 'sonota'];
const run = (files) => {
  const ctx = { FormData };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(SITE, f), 'utf8'), ctx, { filename: f });
  return ctx;
};

test('どのテーマにも、陳情として出せる項目が5つ以上ある（おまかせは1つのテーマから5つ引く）', () => {
  for (const t of THEMES) {
    const w = run(['data/prefs.js', `themes/${t}/asks-national.js`, `themes/${t}/asks-local.js`, `themes/${t}/template.js`, 'data/municipalities.js', 'js/common.js', 'js/places.js', 'js/petition.js']);
    const P = w.makePetition(w.ASKS, w.TEMPLATE);
    const pool = w.ASKS.filter((a) => P.usableFor(a, 'petition'));
    assert.ok(pool.length >= 5, `${t}：陳情として出せる項目が${pool.length}つしかない`);
  }
});

test('おまかせの議会の候補は、住民以外の郵送を受け付けると確かめた議会だけで、住所つきで異なる都道府県に3つ以上ある', () => {
  const w = run(['data/prefs.js', 'data/municipalities.js', 'data/offices.js', 'data/councils.js', 'data/omakase.js', 'js/common.js', 'js/places.js']);
  const prefs = new Set();
  const want = { review: ['review', 'accept'], distribute: ['distribute'] };
  for (const g of Object.keys(want)) {
    assert.ok(w.OMAKASE.groups[g].length >= w.OMAKASE.pick[g] + 2, `${g} の候補が${w.OMAKASE.groups[g].length}議会しかない`);
  }
  for (const r of [...w.OMAKASE.groups.review.map((x) => ({ ...x, g: 'review' })), ...w.OMAKASE.groups.distribute.map((x) => ({ ...x, g: 'distribute' }))]) {
    assert.ok(want[r.g].includes(r.mail[1]), `${r.pref} ${r.key}：住民以外の郵送の扱いが ${r.mail[1]}（${r.g} の組）`);
    assert.ok(['official_site', 'office_reply'].includes(r.route), `${r.pref} ${r.key}：根拠が ${r.route}`);
    assert.ok(r.pop > 0 && r.at, `${r.pref} ${r.key}：人口・確認日がない`);
    assert.ok(w.Places.of(r.pref).some((p) => p.key === r.key), `${r.pref} ${r.key}：議会の一覧にない`);
    assert.ok(w.Places.office(r.pref, r.key).address, `${r.pref} ${r.key}：議会事務局（本庁舎）の住所がない`);
    prefs.add(r.pref);
  }
  assert.ok(prefs.size >= 3, `候補の都道府県が${prefs.size}つしかない`);
});

test('site/data/omakase.js が受け付け方のDBから書き出し直してある（node scripts/intake/intake.js export）', () => {
  const { omakaseText, OMAKASE_FILE } = require('../scripts/intake/intake.js');
  assert.strictEqual(fs.readFileSync(OMAKASE_FILE, 'utf8').replace(/\r\n/g, '\n'), omakaseText());
});

test('おまかせのページが、読み込むスクリプトと要素をそろえている', () => {
  const html = fs.readFileSync(path.join(SITE, 'omakase.html'), 'utf8');
  const js = fs.readFileSync(path.join(SITE, 'js/omakase.js'), 'utf8');
  for (const m of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(SITE, m[1])), `${m[1]} がない`);
  for (const m of js.matchAll(/\$\('(om[A-Za-z]+)'\)/g)) assert.ok(html.includes(`id="${m[1]}"`), `${m[1]} の要素がない`);
});
