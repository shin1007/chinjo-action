#!/usr/bin/env node
// 電話で聞く議会の一覧から、受け付け方のDBで郵送の扱い（住民）がもう決まった議会を外す。
//   node scripts/intake/phone-list.js         → 外して書き直す
//   node scripts/intake/phone-list.js --check → 外す議会があれば一覧を出して終了コード 1（書き直さない）
// 対象：docs/自治体と議会/調査/電話で聞く議会.md の表と、郵送の扱いが不明な議会.csv。
// 返事をDBに反映したあと（メール・フォーム・電話のどれでも）に流す。`intake.js export` からも流れる。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DB = path.join(ROOT, 'site/data/intake/chinjo.jsonl');
const MD = path.join(ROOT, 'docs/自治体と議会/調査/電話で聞く議会.md');
const CSV = path.join(ROOT, 'docs/自治体と議会/調査/郵送の扱いが不明な議会.csv');

const idOf = (pref, to) => { const n = to.replace(/議会$/, ''); return `${pref}/${n === pref ? '@' : n}`; };

// 外す議会の一覧（'県 議会名' の配列）と、書き直したあとの md・csv の中身を返す。書きはしない
function plan() {
  // 郵送（住民）が unknown でなくなった議会の id（都道府県議会は 県/@）
  const resolved = new Set(fs.readFileSync(DB, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => r.methods && r.methods.mail && r.methods.mail.resident !== 'unknown').map((r) => r.id));
  const removed = [];

  // md：表の行（| 順 | 人口 | 県 | 宛先 | …）を外す。順は振り直さない（差分を小さくするため）。LF で書く（Git の中は LF）
  let n = 0;
  const mdLines = [];
  for (const l of fs.readFileSync(MD, 'utf8').split(/\r?\n/)) {
    const c = l.split('|').map((s) => s.trim());
    if (c.length >= 8 && /^\d+$/.test(c[1])) {
      if (resolved.has(idOf(c[3], c[4]))) { removed.push(`${c[3]} ${c[4]}`); continue; }
      n++;
    }
    mdLines.push(l);
  }
  const md = mdLines.join('\n').replace(/(公式サイトからは決められなかった )\d+( 議会の一覧)/, `$1${n}$2`);

  // csv：行ごとに外す（県・議会は2・3列目）
  const csvText = fs.readFileSync(CSV, 'utf8');
  const csvNl = csvText.includes('\r\n') ? '\r\n' : '\n';
  const csv = csvText.split(/\r?\n/).filter((l, i) => {
    if (i === 0 || !l) return true;
    const c = l.split(',');
    return !resolved.has(idOf(c[1], c[2]));
  }).join(csvNl);
  return { removed, md, csv, left: n };
}

function run(check) {
  const p = plan();
  if (check) {
    if (p.removed.length) console.log(`DBで郵送の扱いが決まったのに一覧に残っている議会：${p.removed.length}\n` + p.removed.join('\n'));
    else console.log('一覧とDBは合っている');
  } else {
    fs.writeFileSync(MD, p.md);
    fs.writeFileSync(CSV, p.csv);
    console.log(`電話の一覧から外した議会：${p.removed.length}　残り：${p.left}`);
  }
  return p.removed.length;
}

module.exports = { plan, run };
if (require.main === module) {
  const check = process.argv.includes('--check');
  if (run(check) && check) process.exit(1);
}
