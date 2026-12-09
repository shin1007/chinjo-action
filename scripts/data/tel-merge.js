#!/usr/bin/env node
// tel-crawl.js が作った候補（scripts/.intake-cache/tel/candidates.tsv）のうち、確かなものを site/data/tel.js に足す。
//   node scripts/data/tel-merge.js [--apply]
// 足す条件：議会事務局の近くにあった番号が1つだけ／載っていたページが自治体の公式サイト（*.lg.jp・city./town./vill. などのホスト）
//          会議録の外部サービス（gijiroku.com）・個人のブログは使わない。
// tel.js は「議会の番号（gikai）」。役所の代表番号（main）は、要望書の宛先で使うので site/data/tel-main.js へ移して残す。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DATA = path.join(__dirname, '..', '..', 'site', 'data');
const CAND = path.join(__dirname, '..', '.intake-cache', 'tel', 'candidates.tsv');
const apply = process.argv.includes('--apply');

const load = (f, g) => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(DATA, f), 'utf8'), { window: w }); return w[g] || {}; };
const TEL = load('tel.js', 'TEL');
const MAIN = fs.existsSync(path.join(DATA, 'tel-main.js')) ? load('tel-main.js', 'TEL_MAIN') : {};

const officialHost = (u) => { try { const h = new URL(u).hostname; return /\.lg\.jp$|^(www\d?\.)?(city|town|vill|village)\.|\.go\.jp$/.test(h) && !/gijiroku\.com|sblo\.jp/.test(h); } catch { return false; } };
const rows = fs.readFileSync(CAND, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t'));
let added = 0; let skipped = 0;
// 役所の代表番号（main）を tel-main.js へ移す
for (const p of Object.keys(TEL)) for (const k of Object.keys(TEL[p])) if (TEL[p][k][0] === 'main') { (MAIN[p] = MAIN[p] || {})[k] = TEL[p][k]; }
for (const [id, no, url, , n] of rows) {
  const [p, k] = id.split('/');
  if (n !== '1' || !officialHost(url)) { skipped++; continue; }
  (TEL[p] = TEL[p] || {})[k] = ['gikai', no, url];
  added++;
}
// 役所の代表番号（scripts/data/tel-crawl.js --main）：番号が1つだけか、「代表」と書いてあるもの
const CM = path.join(path.dirname(CAND), 'candidates-main.tsv');
let addedMain = 0;
if (fs.existsSync(CM)) {
  for (const l of fs.readFileSync(CM, 'utf8').split('\n').slice(1).filter(Boolean)) {
    const [id, no, url, quote, n] = l.split('\t');
    const [p, k] = id.split('/');
    if ((MAIN[p] || {})[k]) continue;
    if (n !== '1' && !/代表/.test(quote)) continue;
    (MAIN[p] = MAIN[p] || {})[k] = ['main', no, url];
    addedMain++;
  }
}
console.log(`役所の代表番号を ${addedMain} 件足す`);
console.log(`議会事務局の番号を ${added} 件足す（見送り ${skipped} 件：番号が2つ以上・公式サイトでない）`);
if (!apply) process.exit(0);

const dump = (obj, g, head) => `${head}\nwindow.${g} = {\n${Object.keys(obj).map((p) => `${JSON.stringify(p)}:{\n${Object.keys(obj[p]).map((k) => `${JSON.stringify(k)}:${JSON.stringify(obj[p][k])}`).join(',\n')}}`).join(',\n')}};\n`.replace(/\n/g, '\r\n');
const oldHead = fs.readFileSync(path.join(DATA, 'tel.js'), 'utf8').split(/\r?\n/).slice(0, 2);
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(DATA, 'tel.js'), dump(TEL, 'TEL', `${oldHead[0].replace(/（2026-11-05。/, `（2026-11-05。${today} に scripts/data/tel-crawl.js で議会のページから足した分もある。`)}\r\n${oldHead[1]}`).replace(/\r\n(?=window)/, '\r\n'));
fs.writeFileSync(path.join(DATA, 'tel-main.js'), dump(MAIN, 'TEL_MAIN', `// 自治体（都道府県庁・市区町村役場）の代表番号。要望書の宛先（知事・市区町村長）の窓口を探すときに使う。\r\n// キー：data/sites.js と同じ → ["main", 番号, 載っていたページ]。tel.js（議会事務局の番号）から移した分と、scripts/data/tel-crawl.js --main で足した分。`));
console.log('書き出しました：site/data/tel.js・site/data/tel-main.js');
