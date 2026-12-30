#!/usr/bin/env node
// roster-find-deep.js の結果（/tmp/roster-deep.json など）を site/data/roster.json に足す。既存の URL は上書きしない。
//   node scripts/roster/roster-apply-deep.js <結果.json> [--skip 都道府県/市区町村,...]
// そのあと「見つからない議会」の一覧（docs/自治体と議会/調査/議員名簿のページが見つからない議会.md）を作り直す。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'site', 'data', 'roster.json');
const LOG = path.join(ROOT, 'docs', '自治体と議会', '調査', '議員名簿のページが見つからない議会.md');
const today = () => new Date().toISOString().slice(0, 10);
const res = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const si = process.argv.indexOf('--skip');
const skip = new Set(si > 0 ? process.argv[si + 1].split(',') : []);
const out = JSON.parse(fs.readFileSync(OUT, 'utf8'));
let n = 0;
for (const [id, v] of Object.entries(res)) {
  if (!v.url || skip.has(id) || (out[id] && out[id].url)) continue;
  out[id] = { url: v.url, title: v.title.replace(/&nbsp;/g, ' ').trim(), found_at: v.found_at };
  n++;
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
fs.writeFileSync(OUT, JSON.stringify(sorted, null, 0).replace(/,"(?=[^"]+\/)/g, ',\n"') + '\n');
const miss = Object.entries(sorted).filter(([, v]) => !v.url);
fs.writeFileSync(LOG, [
  '# 議員名簿のページが見つからない議会',
  '',
  `\`node scripts/roster/roster-find.js\` と \`node scripts/roster/roster-find-deep.js\`（公式サイトのリンクを最大3段たどる）が探した結果の残り（最後に更新した日：${today()}）。公式サイトのリンクをたどっても「議員名簿」などのページが見つからなかった議会。`,
  'ブラウザで名簿のページを見つけたら、その URL を伝えてもらえれば site/data/roster.json に足す。',
  '',
  ...miss.map(([id]) => {
    const [p, m] = id.split('/');
    const name = m === '@' ? `${p}議会` : `${p}${m.replace(/^.+?郡/, '')}議会`;
    return `- [ ] ${name}：[検索](https://www.google.com/search?q=${encodeURIComponent(`${name} 議員名簿`)})`;
  }),
  '',
].join('\n'));
console.log(`足した ${n} 件・まだない ${miss.length} 件`);
