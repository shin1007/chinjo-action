// 住民以外の陳情を「審査するかどうかを議長が決める」議会（nonresident = chair_decides）などを、出典の原文つきで chinjo.jsonl に入れる。何度流しても同じ結果になる。
//   node scripts/intake/intake-chair.js <spec.jsonl>
// spec の1行：{"id","set":{"mail":"chair_decides",...},"quote","url","checked_at","route","confidence","effect"?}
//   set の値は methods.<出し方>.nonresident に入れる。effect があれば nonresident_rule.effect も直す。
const fs = require('fs');
const path = require('path');
const { readJsonl, writeJsonl } = require('./jsonl');
const FILE = path.join(__dirname, '..', '..', 'site/data/intake/chinjo.jsonl');
const rows = readJsonl(FILE);
const byId = new Map(rows.map((r) => [r.id, r]));
const specs = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('//')).map((l) => JSON.parse(l));
let n = 0;
for (const s of specs) {
  const r = byId.get(s.id);
  if (!r) { console.error('ない：' + s.id); process.exitCode = 1; continue; }
  const fields = [];
  for (const [m, v] of Object.entries(s.set)) { r.methods[m].nonresident = v; fields.push(`methods.${m}.nonresident`); n++; }
  if (s.effect && r.nonresident_rule) { r.nonresident_rule.effect = s.effect; fields.push('nonresident_rule'); }
  r.sources = (r.sources || []).filter((x) => x.from !== 'intake-chair');
  r.sources.push({ fields, quote: s.quote, ...(s.url ? { url: s.url } : {}), checked_at: s.checked_at, route: s.route, confidence: s.confidence, from: 'intake-chair' });
}
writeJsonl(FILE, rows);
console.log(`${n} か所を書き込んだ`);
