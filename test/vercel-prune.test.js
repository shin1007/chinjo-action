const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PRUNE, KEEP, SITE } = require('../scripts/tools/vercel-prune');

const ROOT = path.join(SITE, '..');
const walk = (d, acc = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, acc); else acc.push(p); } return acc; };

test('公開物から外すファイルは、サイトの js・html・api から読まれていない', () => {
  const srcs = [...walk(path.join(SITE, 'js')), ...walk(SITE).filter((f) => f.endsWith('.html')), ...walk(path.join(ROOT, 'api'))]
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  // コメントで触れるだけのものは fetch / readFileSync / import の形で探す
  const used = (rel) => new RegExp(`(fetch|readFileSync|require|src=|href=)[^\\n]{0,80}${rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(srcs);
  for (const rel of PRUNE) assert.ok(!used(rel), `${rel} は読まれている`);
});

test('api が読む pubcom-open.json は外さない', () => {
  for (const k of KEEP) assert.ok(!PRUNE.some((p) => k === p || k.startsWith(p + '/')), k);
  assert.ok(fs.existsSync(path.join(SITE, KEEP[0])));
});

test('vercel.json の buildCommand が vercel-prune を呼ぶ', () => {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.match(v.buildCommand, /vercel-prune\.js --apply/);
});
