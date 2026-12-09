#!/usr/bin/env node
// 議会事務局の番号がまだない議会の「確認リスト」を、人口の多い順に作る（運営者が直接確かめる用。docs/非公開/ に書くので Git に入らない）。
//   node scripts/data/tel-list.js
// 材料：scripts/data/tel-crawl.js が scripts/.intake-cache/tel/ に書く candidates.tsv（候補）と report.tsv（見つからなかった理由）
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const CACHE = path.join(ROOT, 'scripts', '.intake-cache', 'tel');
// docs/非公開/ は Git に入らないので、ワークツリーでなく元のフォルダにある。環境変数 PRIVATE_DOCS があればそれを使う
const mainDir = () => { try { return path.dirname(path.resolve(ROOT, require('child_process').execSync('git rev-parse --git-common-dir', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim())); } catch { return ROOT; } };
const OUT = path.join(process.env.PRIVATE_DOCS || path.join(mainDir(), 'docs', '非公開'), '自治体と議会', '議会事務局の電話番号の確認リスト.md');

const SITES = {}; const TEL = {}; const MAIN = {};
const ctx = { PrefData: { put: (p, d) => { SITES[p] = d.SITES || {}; TEL[p] = d.TEL || {}; MAIN[p] = d.TEL_MAIN || {}; } } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(ROOT, 'site/data/pref'))) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site/data/pref', f), 'utf8'), ctx);

const pop = {};
for (const l of fs.readFileSync(path.join(ROOT, 'site/data/intake/chinjo.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l); pop[`${r.pref}/${r.level === 'pref' ? '@' : r.name}`] = r.population || 0;
}
const readTsv = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')) : []);
const cand = {}; for (const c of readTsv(path.join(CACHE, 'candidates.tsv'))) cand[c[0]] = c;
const rep = {}; for (const c of readTsv(path.join(CACHE, 'report.tsv'))) rep[c[0]] = c;

// 巡回の記録（.intake-cache/tel）がないときは、いまあるリストから「番号が分かった議会」の行を外すだけにする（intake.js export から自動で呼ぶ）
if (!fs.existsSync(path.join(CACHE, 'report.tsv')) && fs.existsSync(OUT)) {
  const have = new Set(); let haveN = 0;
  for (const pref of Object.keys(SITES)) {
    for (const key of Object.keys(SITES[pref])) {
      const t = (TEL[pref] || {})[key];
      if (t && t[0] === 'gikai') { haveN++; have.add(key === '@' ? `${pref}議会` : `${pref} ${key.replace(/^.*郡/, '')}議会`); }
    }
  }
  const keep = []; const cnt = {};
  let sec = ''; let removed = 0; let a = 0; let b = 0;
  for (const l of fs.readFileSync(OUT, 'utf8').split('\n')) {
    if (l.startsWith('## A')) sec = 'A'; else if (l.startsWith('## B')) sec = 'B';
    const c = l.split(' | ');
    const isRow = sec && l.startsWith('| ') && c.length > 3 && /^\| [\d,]*$/.test(c[0]);
    if (isRow && have.has(c[1])) { removed++; continue; }
    if (isRow) { if (sec === 'A') a++; else { b++; const k = c[3].replace(/（.*/, ''); cnt[k] = (cnt[k] || 0) + 1; } }
    keep.push(l);
  }
  const out = keep.join('\n')
    .replace(/現在、議会事務局の番号が分かっているのは \d+ 議会。足りないのは \d+ 議会。/, `現在、議会事務局の番号が分かっているのは ${haveN} 議会。足りないのは ${a + b} 議会。`)
    .replace(/\*\*A（\d+）\*\*/, `**A（${a}）**`).replace(/\*\*B（\d+）\*\*/, `**B（${b}）**`)
    .replace(/(\*\*B（\d+）\*\*[^\n]*\n {2}- )[^\n]*/, (m, p) => p + Object.entries(cnt).map(([k, v]) => `${k}：${v}`).join('、'));
  fs.writeFileSync(OUT, out);
  console.log(`確認リスト：番号が分かった ${removed} 議会の行を外した（A ${a} / B ${b}）`);
  process.exit(0);
}
const A = []; const B = [];
for (const pref of Object.keys(SITES)) {
  for (const key of Object.keys(SITES[pref])) {
    const t = (TEL[pref] || {})[key];
    if (t && t[0] === 'gikai') continue;
    const id = `${pref}/${key}`;
    const name = key === '@' ? `${pref}議会` : `${pref} ${key.replace(/^.*郡/, '')}議会`;
    const m = (MAIN[pref] || {})[key];
    const mainNo = m ? (m[0] === 'direct' ? m[4] : m[1]) : '';
    const r = rep[id] || [];
    const top = r[1] || (SITES[pref][key] || [])[0] || '';
    const q = encodeURIComponent(`${key === '@' ? pref : key.replace(/^.*郡/, '')}議会事務局 電話番号`);
    const row = { name, top, mainNo, pop: pop[id] || 0, reason: r[2] || '巡回の対象外', seen: (r[5] || '').replace(/\|/g, '/'), search: `https://www.google.com/search?q=${q}` };
    if (cand[id]) A.push({ ...row, no: cand[id][1], page: cand[id][2], quote: cand[id][3], n: cand[id][4] }); else B.push(row);
  }
}
A.sort((a, b) => b.pop - a.pop); B.sort((a, b) => b.pop - a.pop);
const cnt = {};
for (const r of B) { const k = r.reason.replace(/（.*/, ''); cnt[k] = (cnt[k] || 0) + 1; }
const num = (n) => (n ? n.toLocaleString() : '');
const have = Object.values(TEL).reduce((s, o) => s + Object.values(o).filter((x) => x[0] === 'gikai').length, 0);
let out = `# 議会事務局の電話番号の確認リスト（${new Date().toISOString().slice(0, 10)} 作成）

運営者が直接確認して、分かった番号を Claude に伝える（Claude が site/data/tel.js に足す）。このファイルは Git に入れない。人口の多い順。

- 現在、議会事務局の番号が分かっているのは ${have} 議会。足りないのは ${A.length + B.length} 議会。
- **A（${A.length}）**：公式サイトのページ（陳情の案内ページ → 議会のトップ → そこからのリンク）から候補の番号を読み取れたが、番号が2つ以上あった・自治体のサイトでなかったなどで足さなかったもの。ページを開いて、議会事務局の番号を選ぶ。【画像】と付いたものは、画像の文字を機械で読んだもので、読み違いがありうる。
- **B（${B.length}）**：議会事務局の近くに番号を読み取れなかったもの。「理由」の欄で、巡回がどこまで見たかが分かる。
  - ${Object.entries(cnt).map(([k, v]) => `${k}：${v}`).join('、')}
  - **番号なし**＝陳情の案内ページ・議会のトップと、そこからたどった「事務局」「お問い合わせ」などのページを開いたが、議会事務局の文字の近くに番号がなかった。ページにあった番号（役場の代表のことが多い）を「ページにあった番号」に載せた。
  - **リンクなし**＝ページは開けたが、事務局・お問い合わせなどのリンクがなかった。
  - **開けなかった**＝ページに接続できなかった・拒否された。
  - **巡回の対象外**＝議会のページの URL がなく、公式サイトのトップだけ載せた。

電話帳サイトで確かめたときは、「電話帳による」と伝えてほしい（Claude が一次資料に当たれていない資料に番号を付けて残す）。

## A：候補を選ぶ

| 人口 | 議会 | 候補の番号 | 載っていたページ | 近くの文 |
|---|---|---|---|---|
`;
for (const r of A) out += `| ${num(r.pop)} | ${r.name} | ${r.no}${r.n > 1 ? `（ほか${r.n - 1}件）` : ''} | [ページ](${r.page}) | ${r.quote.replace(/\|/g, '/').slice(0, 70)} |\n`;
out += '\n## B：探す\n\n| 人口 | 議会 | 見たところ | 理由 | ページにあった番号 | 役所の代表 | 検索 |\n|---|---|---|---|---|---|---|\n';
for (const r of B) out += `| ${num(r.pop)} | ${r.name} | ${r.top ? `[開く](${r.top})` : ''} | ${r.reason} | ${r.seen.slice(0, 110)} | ${r.mainNo || ''} | [検索](${r.search}) |\n`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`A ${A.length} / B ${B.length}`, cnt);
