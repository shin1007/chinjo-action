// すべてのテーマの項目データの形を確かめる。書き足したときの抜け（必ずある欄・refs の URL・id の重なり）を防ぐ。
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const THEMES = fs.readdirSync(path.join(SITE, 'themes')).filter((d) => fs.existsSync(path.join(SITE, 'themes', d, 'asks-national.js')));

function asks(theme) {
  const ctx = {};
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['asks-national.js', 'asks-local.js']) {
    const p = path.join(SITE, 'themes', theme, f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: `themes/${theme}/${f}` });
  }
  return ctx.ASKS || [];
}

for (const theme of THEMES) {
  const items = asks(theme);
  test(`${theme}：項目がある`, () => assert.ok(items.length > 0));
  test(`${theme}：「迷ったらこの3つ」（theme.js の recommend）が、ある項目の id を3つ指している`, () => {
    const ctx = {};
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SITE, 'themes', theme, 'theme.js'), 'utf8'), ctx);
    const rec = ctx.THEME.recommend || [];
    assert.strictEqual(rec.length, 3, `${theme} の recommend は3つ`);
    for (const id of rec) assert.ok(items.some((a) => a.id === id), `${theme} の recommend にない項目：${id}`);
    assert.ok(items.every((a) => !('defaultOn' in a)), 'defaultOn は使っていない（recommend に移した）');
  });
  test(`${theme}：件名の前置き（template.js）が、項目の title でくり返されない`, () => {
    const ctx = {};
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SITE, 'themes', theme, 'template.js'), 'utf8'), ctx);
    const T = ctx.TEMPLATE || {};
    const bad = [];
    for (const a of items) {
      const t = { ...T, ...(a.template || {}) };
      const s = (a.scope === 'national' ? t.subjectNational : t.subjectLocal) || '';
      // 「国民の健康を守るため、{内容}…」の「国民の健康を守る」が title にもあると、件名で同じ言葉が二度続く
      const pre = s.split('{内容}')[0].replace(/[、，]$/, '').replace(/ため$/, '');
      if (pre.length >= 4 && (a.title || '').includes(pre)) bad.push(`${a.id}：${s.replace('{内容}', a.title)}`);
    }
    assert.deepStrictEqual(bad, [], `件名で前置きが二重になる：\n${bad.join('\n')}`);
  });
  test(`${theme}：id が重ならない`, () => {
    const ids = items.map((a) => a.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.strictEqual(dup.length, 0, `重なり: ${dup.join(', ')}`);
  });
  test(`${theme}：必ずある欄がそろっている`, () => {
    for (const a of items) {
      for (const k of ['id', 'scope', 'label']) assert.ok(typeof a[k] === 'string' && a[k], `${a.id} の ${k}`);
      assert.ok(['national', 'local'].includes(a.scope), `${a.id} の scope: ${a.scope}`);
    }
  });
  test(`${theme}：陳情向け・要望向けの分け（route・yoboText）`, () => {
    for (const a of items) {
      if (a.scope === 'national') {
        assert.strictEqual(a.route, undefined, `${a.id}：国への意見書の項目に route は書かない（陳情向けだけ）`);
        assert.strictEqual(a.yoboText, undefined, `${a.id}：国への意見書の項目に yoboText は書かない`);
        continue;
      }
      assert.ok(['chinjo', 'yobo', 'both'].includes(a.route), `${a.id} の route: ${a.route}`);
      if (a.route === 'both') {
        assert.ok(typeof a.yoboText === 'string' && a.yoboText.endsWith('こと。'), `${a.id}：どちらでも向きの項目には、「こと。」で終わる yoboText が要る`);
        assert.notStrictEqual(a.yoboText, a.text, `${a.id}：yoboText は陳情書の text と別の文にする`);
      } else {
        assert.strictEqual(a.yoboText, undefined, `${a.id}：yoboText は route が both のときだけ`);
      }
      if (a.route !== 'chinjo') assert.ok(a.forStaff, `${a.id}：要望書でも使う項目には、実施のイメージ（forStaff）が要る`);
    }
  });
  test(`${theme}：refs の形と URL`, () => {
    for (const a of items) {
      if (a.refs === undefined) continue;
      assert.ok(Array.isArray(a.refs), `${a.id} の refs が配列でない`);
      for (const r of a.refs) {
        assert.ok(typeof r.t === 'string' && r.t, `${a.id} の refs に題名がない`);
        if (r.url !== undefined) assert.match(r.url, /^https?:\/\/[^\s]+$/, `${a.id} の URL: ${r.url}`);
      }
    }
  });
}

test('wizard.js の「テーマを選ぶ」画面の一覧が、テーマの一覧（scripts/tools/pages.js）と同じ', () => {
  const src = fs.readFileSync(path.join(SITE, 'js', 'wizard.js'), 'utf8');
  const m = src.match(/const PICK_THEMES = (\[\[.*?\]\])\.map/);
  assert.ok(m, 'PICK_THEMES が見つかりません');
  const inJs = Array.from(vm.runInNewContext(m[1]), (x) => x[0]);
  const pages = fs.readFileSync(path.join(ROOT, 'scripts', 'tools', 'pages.js'), 'utf8');
  const inPages = [...pages.matchAll(/^  \{ id: '([a-z]+)', label:/gm)].map((x) => x[1]);
  assert.deepStrictEqual(inJs, inPages);
});

test('作成画面のステップ名：templates/make.html と wizard.js の STEP_NAMES が同じ', () => {
  const src = fs.readFileSync(path.join(SITE, 'js', 'wizard.js'), 'utf8');
  const m = src.match(/const STEP_NAMES = (\{[^}]*\})/);
  assert.ok(m, 'STEP_NAMES が見つかりません');
  const names = vm.runInNewContext(`(${m[1]})`);
  const html = fs.readFileSync(path.join(ROOT, 'templates', 'make.html'), 'utf8');
  for (const [key, label] of Object.entries(names)) {
    assert.ok(html.includes(`data-progress-step="${key}">${label}</li>`), `${key}：${label}`);
  }
});
