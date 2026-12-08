#!/usr/bin/env node
// 電話で聞く議会の一覧から、受け付け方のDBで郵送の扱い（住民）がもう決まった議会を外す。
//   node scripts/intake/phone-list.js         → 外して書き直す
//   node scripts/intake/phone-list.js --check → 外す議会があれば一覧を出して終了コード 1（書き直さない）
// 対象：docs/自治体と議会/調査/電話で聞く議会.md の表と、郵送の扱いが不明な議会.csv。
// 返事をDBに反映したあと（メール・フォーム・電話のどれでも）に流す。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DB = path.join(ROOT, 'site/data/intake/chinjo.jsonl');
const MD = path.join(ROOT, 'docs/自治体と議会/調査/電話で聞く議会.md');
const CSV = path.join(ROOT, 'docs/自治体と議会/調査/郵送の扱いが不明な議会.csv');
const check = process.argv.includes('--check');

// 郵送（住民）が unknown でなくなった議会の id（都道府県議会は 県/@）
const resolved = new Set(fs.readFileSync(DB, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  .filter((r) => r.methods && r.methods.mail && r.methods.mail.resident !== 'unknown').map((r) => r.id));
const idOf = (pref, to) => { const n = to.replace(/議会$/, ''); return `${pref}/${n === pref ? '@' : n}`; };

const removed = [];

// ---- md：表の行（| 順 | 人口 | 県 | 宛先 | …）を外す（順は振り直さない。差分を小さくするため）
const mdText = fs.readFileSync(MD, 'utf8');
const nl = '\n'; // 作業コピーが CRLF でも LF で書く（Git の中は LF）
let n = 0;
const mdLines = [];
for (const l of mdText.split(/\r?\n/)) {
  const c = l.split('|').map((s) => s.trim());
  if (c.length >= 8 && /^\d+$/.test(c[1])) {
    if (resolved.has(idOf(c[3], c[4]))) { removed.push(`${c[3]} ${c[4]}`); continue; }
    n++;
    mdLines.push(l);
  } else mdLines.push(l);
}
const mdOut = mdLines.join(nl).replace(/(公式サイトからは決められなかった )\d+( 議会の一覧)/, `$1${n}$2`);

// ---- csv：行ごとに（県・議会は2・3列目）外す
const csvText = fs.readFileSync(CSV, 'utf8');
const csvNl = csvText.includes('\r\n') ? '\r\n' : '\n';
const csvLines = csvText.split(/\r?\n/);
const csvOut = csvLines.filter((l, i) => {
  if (i === 0 || !l) return true;
  const c = l.split(',');
  return !resolved.has(idOf(c[1], c[2]));
}).join(csvNl);

if (check) {
  if (removed.length) { console.log(`DBで郵送の扱いが決まったのに一覧に残っている議会：${removed.length}\n` + removed.join('\n')); process.exit(1); }
  console.log('一覧とDBは合っている');
} else {
  fs.writeFileSync(MD, mdOut);
  fs.writeFileSync(CSV, csvOut);
  console.log(`外した議会：${removed.length}　残り：${n}`);
  if (removed.length) console.log(removed.join('\n'));
}
