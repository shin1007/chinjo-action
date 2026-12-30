#!/usr/bin/env node
// 案内ページを人が読んで確かめた結果を、chinjo.jsonl の unknown（空）の項目だけに書き込む。既存の値と食い違うときは上書きせず、note に「要確認」を付ける。
//   node scripts/intake/intake-fill.js <spec.jsonl> [--dry]
// spec の1行：{"id":"東京都/立川市","checked_at":"2026-12-30","items":[{"url":"…","quote":"案内ページの一文（原文のまま）","set":{"methods.mail.resident":"accept","deadline":"定例会初日の10日前（必着）","sessions":"3・6・9・12"}}],"unresolved":"案内ページを読んだが、…の記載がなかった（2026-12-30）"}
//   set のキー：methods.<hand|mail|email|form|fax>.<resident|nonresident>・deadline・sessions・name_published・statement・result_notice・anonymous_ok・anyone_can_submit・copies・format・email_addr
//   unresolved：読んだが書いてなかったこと（unknown のままにする理由）。items があっても、残った unknown の理由として置ける
// 根拠は sources に route: official_site, confidence: confirmed, from: intake-fill で足す（同じ url＋fields の根拠は入れ替える）。
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', '..', 'site/data/intake/chinjo.jsonl');
const dry = process.argv.includes('--dry');
const rows = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const byId = new Map(rows.map((r) => [r.id, r]));
const specs = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('//')).map((l) => JSON.parse(l));
const EMPTY = (v) => v === undefined || v === null || v === '' || v === 'unknown';
const SIMPLE = ['deadline', 'sessions', 'name_published', 'statement', 'result_notice', 'anonymous_ok', 'anyone_can_submit', 'copies', 'format', 'email_addr'];
let filled = 0, conflicts = 0, rowsTouched = 0;
for (const s of specs) {
  const r = byId.get(s.id);
  if (!r) { console.error('ない：' + s.id); process.exitCode = 1; continue; }
  const date = s.checked_at;
  let touched = false;
  for (const it of s.items || []) {
    const fields = [];
    for (const [k, v] of Object.entries(it.set || {})) {
      const m = k.match(/^methods\.(hand|mail|email|form|fax)\.(resident|nonresident)$/);
      let cur, put;
      if (m) { cur = r.methods[m[1]][m[2]]; put = (x) => { r.methods[m[1]][m[2]] = x; }; }
      else if (SIMPLE.includes(k)) { cur = r[k]; put = (x) => { r[k] = x; }; }
      else { console.error(`不明なキー ${s.id} ${k}`); process.exitCode = 1; continue; }
      if (EMPTY(cur)) { put(v); fields.push(k); filled++; }
      else if (cur !== v) {
        const msg = `要確認：${k} は既存「${cur}」、${date} に ${it.url} で「${v}」と読んだ。`;
        if (!(r.note || '').includes(msg)) r.note = r.note ? `${r.note} ${msg}` : msg;
        conflicts++;
      }
    }
    if (fields.length) {
      r.sources = (r.sources || []).filter((x) => !(x.from === 'intake-fill' && x.url === it.url && JSON.stringify(x.fields) === JSON.stringify(fields)));
      r.sources.push({ fields, quote: it.quote, url: it.url, checked_at: date, route: 'official_site', confidence: 'confirmed', from: 'intake-fill' });
      touched = true;
    }
  }
  if (s.unresolved) { r.unresolved = s.unresolved; touched = true; }
  if (touched) rowsTouched++;
}
if (!dry) fs.writeFileSync(FILE, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`${rowsTouched} 議会・${filled} 項目を書いた・食い違い ${conflicts} 件（note に要確認）${dry ? '（--dry：書いていない）' : ''}`);
