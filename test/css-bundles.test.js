// ページが使うクラスの CSS を読み込み忘れていないか。
// style.css（全ページ共通）以外の CSS は、ページの種類ごとに1本だけ読む（scripts/tools/pages.js の cssBundle）。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const site = path.join(__dirname, '..', 'site');
const css = {};
for (const n of ['style', 'app', 'top', 'pubcom', 'misc']) css[n] = fs.readFileSync(path.join(site, 'css', `${n}.css`), 'utf8');
// 各 CSS が定義するクラス名
const defined = (src) => new Set([...src.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
const defs = Object.fromEntries(Object.entries(css).map(([k, v]) => [k, defined(v)]));

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
  });
}

test('ページが使うクラスは、読み込んでいる CSS のどれかにある（style.css 以外は、別の CSS にだけあるクラスを使わない）', () => {
  const bad = [];
  for (const f of htmlFiles(site)) {
    const html = fs.readFileSync(f, 'utf8');
    const loaded = new Set(['style', ...[...html.matchAll(/href="\/css\/(app|top|pubcom|misc)\.css/g)].map((m) => m[1])]);
    const used = new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean));
    for (const c of used) {
      if ([...loaded].some((n) => defs[n].has(c))) continue;
      const where = Object.keys(defs).filter((n) => !loaded.has(n) && defs[n].has(c));
      if (where.length) bad.push(`${path.relative(site, f)}: .${c} は ${where.join('/')}.css にある`);
    }
  }
  assert.deepStrictEqual(bad.slice(0, 20), [], `読み込み忘れ ${bad.length} 件`);
});

test('style.css 以外の CSS は、1ページに1本まで', () => {
  for (const f of htmlFiles(site)) {
    const n = [...fs.readFileSync(f, 'utf8').matchAll(/href="\/css\/(app|top|pubcom|misc)\.css/g)].length;
    assert.ok(n <= 1, `${path.relative(site, f)} に ${n} 本`);
  }
});
