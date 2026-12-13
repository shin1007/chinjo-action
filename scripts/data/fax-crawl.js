#!/usr/bin/env node
// FAX で陳情・要望を出せる議会・自治体の FAX 番号を集めて site/data/fax.js に書く（#877）。
//   1. 受け付け方のDB（site/data/intake/*.jsonl）の出典の引用（公式の案内ページ・事務局の返事）に「FAX 番号」があれば使う
//   2. --fetch を付けると、番号の分からない議会・自治体の案内ページ（なければ公式サイトのトップ）を開いて「FAX」の近くの番号を拾う
//      議会は「議会事務局」の近くか、議会のページ（URL に gikai など）にあるものだけ。同じホストには1.2秒あけて開く。議会・自治体には連絡しない
// 対象は FAX で受け付ける（accept・review・distribute）と分かっている議会・自治体だけ。
//   node scripts/data/fax-crawl.js [--fetch]
// 書き出し：window.FAX = { 都道府県: { 市区町村（都道府県は "@"）: { c: [番号, 載っていたページ], y: [番号, 載っていたページ] } } }
//   c は議会事務局（陳情）、y は役所（要望）。載っていたページが空なのは、事務局の返事のメールの署名など
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'site', 'data', 'fax.js');
const OK = ['accept', 'review', 'distribute'];

const norm = (s) => String(s || '').normalize('NFKC').replace(/[‐‑–—−ー－]/g, '-');
const LABEL = /(FAX|Fax|fax|ファクス|ファックス|ファクシミリ)/;
const NUM = /0\d{1,4}\s?[-(（)）]\s?\d{1,4}\s?[-)）]\s?\d{3,4}/;
const clean = (n) => norm(n).replace(/\s/g, '').replace(/[()（）]/g, '-').replace(/--/g, '-').replace(/^-|-$/g, '');
const valid = (n) => /^0\d{1,4}-\d{1,4}-\d{3,4}$/.test(n) && n.replace(/-/g, '').length === 10;

// 文の中の「FAX：番号」を、出てきた順に拾う。ラベルと番号のあいだは数字以外で10字まで
function faxNumbers(text) {
  const t = norm(text);
  const out = [];
  const re = new RegExp(LABEL.source + '[^0-9]{0,10}(' + NUM.source + ')', 'g');
  for (const m of t.matchAll(re)) {
    const n = clean(m[2]);
    if (valid(n)) out.push({ n, at: m.index });
  }
  return out;
}
// 議会事務局の番号：「議会事務局」「議会局」のあと200字までにある FAX
function gikaiFax(text) {
  const t = norm(text);
  for (const m of t.matchAll(/議会事務局|議会局|議会事務所/g)) {
    const hit = faxNumbers(t.slice(m.index, m.index + 200))[0];
    if (hit) return hit.n;
  }
  return '';
}

const keyOf = (r) => `${r.pref}/${r.level === 'pref' ? '@' : r.name}`;
const accepts = (r) => r.methods && r.methods.fax && (OK.includes(r.methods.fax.resident) || OK.includes(r.methods.fax.nonresident));
const rowsOf = (t) => fs.readFileSync(path.join(ROOT, 'site/data/intake', `${t}.jsonl`), 'utf8').split('\n').filter(Boolean).map(JSON.parse);

// 1. 出典の引用から
function fromSources(r, kind) {
  for (const s of r.sources || []) {
    if (!['official_site', 'office_reply'].includes(s.route)) continue;
    const q = s.quote || '';
    const n = kind === 'c' ? (gikaiFax(q) || (/gikai|giji|assembly|council/i.test(s.url || '') || s.route === 'office_reply' ? (faxNumbers(q)[0] || {}).n : '')) : (faxNumbers(q)[0] || {}).n;
    if (n) return [n, s.route === 'office_reply' ? '' : (s.url || '')];
  }
  return null;
}

// 2. ページを開いて
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lastAt = {};
async function pageText(url) {
  const host = new URL(url).host;
  const wait = (lastAt[host] || 0) + 1200 - Date.now();
  lastAt[host] = Date.now() + Math.max(0, wait);
  if (wait > 0) await sleep(wait);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || (ct && !/html/i.test(ct))) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html;
    try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    return html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<img\s[^>]*\salt=["']([^"']+)["'][^>]*>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  } catch { return ''; } finally { clearTimeout(timer); }
}
async function fromPages(r, kind) {
  for (const url of [r.page_url, r.top_url].filter(Boolean)) {
    if (/\.pdf($|\?)/i.test(url)) continue;
    const text = await pageText(url);
    if (!text) continue;
    // 議会：案内ページか議会のページなら最初の FAX、そうでなければ「議会事務局」の近くの FAX だけ
    const own = url === r.page_url || /gikai|giji|assembly|council/i.test(url);
    const n = kind === 'c' ? (gikaiFax(text) || (own ? (faxNumbers(text)[0] || {}).n : '')) : (faxNumbers(text)[0] || {}).n;
    if (n) return [n, url];
  }
  return null;
}

async function main() {
  const fetchToo = process.argv.includes('--fetch');
  const old = {};
  if (fs.existsSync(OUT)) { const w = {}; new Function('window', fs.readFileSync(OUT, 'utf8'))(w); Object.assign(old, w.FAX || {}); }
  const FAX = {};
  const put = (r, kind, v) => { ((FAX[r.pref] = FAX[r.pref] || {})[r.level === 'pref' ? '@' : r.name] = FAX[r.pref][r.level === 'pref' ? '@' : r.name] || {})[kind] = v; };
  const count = { c: [0, 0], y: [0, 0] };
  for (const [t, kind] of [['chinjo', 'c'], ['yobo', 'y']]) {
    for (const r of rowsOf(t).filter(accepts)) {
      count[kind][1]++;
      const prev = ((old[r.pref] || {})[r.level === 'pref' ? '@' : r.name] || {})[kind];
      let v = fromSources(r, kind);
      if (!v && fetchToo) v = await fromPages(r, kind);
      if (!v && prev) v = prev; // 開けなかったときは前の値を残す
      if (v) { put(r, kind, v); count[kind][0]++; }
    }
  }
  const sorted = {};
  for (const p of Object.keys(FAX).sort()) { sorted[p] = {}; for (const k of Object.keys(FAX[p]).sort()) sorted[p][k] = FAX[p][k]; }
  const body = Object.entries(sorted).map(([p, o]) => `${JSON.stringify(p)}:{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}`).join(',\n');
  fs.writeFileSync(OUT, `// FAX で陳情・要望を出せる議会・自治体の FAX 番号（scripts/data/fax-crawl.js が書く。手で直さない）。
// 公式の案内ページ・議会のページ・公式サイトのトップ、事務局の返事のメールの署名にあった番号を機械的に読み取ったもの。
// キー：data/tel.js と同じ → { c：議会事務局（陳情）, y：役所（要望） } = [番号, 載っていたページ（空は事務局の返事）]
window.FAX = {
${body}
};
`);
  console.log(`FAX の番号：議会 ${count.c[0]}/${count.c[1]}・自治体 ${count.y[0]}/${count.y[1]}`);
}

if (require.main === module) main();
module.exports = { faxNumbers, gikaiFax };
