// CSS の var(--名前) が、どこかで定義されているか（定義のない変数は、色が抜けたり暗い表示で読めなくなる）。
// 第2引数のフォールバック付き（var(--x, #fff)）も、変数の定義を1か所にそろえるため禁止する。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'site', 'css');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.css'));
const src = files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);
// JS が実行時に setProperty する変数（site/js から探す）
const js = fs.readdirSync(path.join(__dirname, '..', 'site', 'js')).map((f) => fs.readFileSync(path.join(__dirname, '..', 'site', 'js', f), 'utf8')).join('\n');
const runtime = [...js.matchAll(/setProperty\(\s*'(--[\w-]+)'/g)].map((m) => m[1]);
const defined = new Set(runtime.concat(src.flatMap(([, s]) => [...s.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))));

test('使っている CSS 変数はすべて定義されている', () => {
  const bad = src.flatMap(([f, s]) => [...s.matchAll(/var\((--[\w-]+)/g)].filter((m) => !defined.has(m[1])).map((m) => `${f}: ${m[1]}`));
  assert.deepStrictEqual([...new Set(bad)], []);
});

test('var() に色のフォールバックを書かない（定義側の色を変数に一本化する）', () => {
  const bad = src.flatMap(([f, s]) => [...s.matchAll(/var\(--[\w-]+,\s*#[0-9a-fA-F]{3,8}\)/g)].map((m) => `${f}: ${m[0]}`));
  assert.deepStrictEqual(bad, []);
});
