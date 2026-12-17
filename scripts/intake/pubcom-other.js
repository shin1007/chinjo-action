#!/usr/bin/env node
// 「その他」の区分（独立行政法人・特殊法人・日本銀行・国会・広域連合など。e-Gov に載らない機関）の、いま募集中の意見募集を、
// 各機関のサイトから読んで、案件の台帳（site/data/pubcom/items.jsonl）に書き足す。
//   node scripts/intake/pubcom-other.js [--only 機関名の一部] [--dry]
// 読む機関は scripts/intake/pubcom-other-sources.json（kind: list＝意見募集の一覧ページ／rss＝RSS・RDF の URL／news＝トップとお知らせの一覧から「意見募集」を含むものを拾う）。
// 案件ごとにそのページを開き、「期間・期限・締切・必着」のあとの日付から締切を読む。読めなければ載せない。
// 調達の意見招請（WTO 案件）・結果の公表・採用などは載せない。機関のサイトに、このサイトだと名乗って、1.5秒おきに読む。
'use strict';
const fs = require('fs');
const path = require('path');
const db = require('./pubcom-db.js');
const { feedItems } = require('./pubcom-news.js');

const UA = 'chinjo-action (public comment check for non-ministry bodies; https://chinjo-action.vercel.app)';
const KW = /パブリック[・\s]?コメント|意見募集|意見公募|意見の募集|ご意見を?募集|意見を募集|public.?comment|pubcom/i;
const NEWS = /お知らせ|新着|ニュース|トピックス|information|news|whatsnew|公募|募集/i;
const SKIP = /意見招請|調達|入札|企画競争|プロポーザル|業務委託|仕様書|結果|採用|公示|English|サイトマップ|ご意見・お問い合わせ|ご意見・ご感想/;
const LISTLINK = /案|計画|指針|ガイドライン|基準|規程|規則|方針|意見|パブリック|について/;
const MAX_DETAIL = 25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// curl で読む（Node の fetch だと、一部のサイトが中身のない 202 を返すため。名乗り（User-Agent）は同じ。ボット拒否は避けず、読めなければ飛ばす）
const { execFile } = require('child_process');
const curl = (url) => new Promise((resolve, reject) => execFile('curl', ['-sL', '-m', '25', '-A', UA, '-D', '-', '-o', '-', '-w', '\n%{http_code} %{url_effective}', url], { encoding: 'buffer', maxBuffer: 20 * 1024 * 1024 }, (err, out) => (err && !out.length ? reject(err) : resolve(out))));
async function getText(url) {
  const out = await curl(url);
  const tail = out.slice(out.lastIndexOf(0x0a) + 1).toString();
  const [code, finalUrl] = [tail.split(' ')[0], tail.slice(tail.indexOf(' ') + 1)];
  if (code !== '200') throw new Error(code);
  // -D - で出したヘッダ（リダイレクトがあれば複数）と本文を分ける
  const text = out.slice(0, out.lastIndexOf(0x0a));
  let buf = text; let head = '';
  while (buf.slice(0, 5).toString() === 'HTTP/') { const k = buf.indexOf('\r\n\r\n'); head = buf.slice(0, k).toString('latin1'); buf = buf.slice(k + 4); }
  let cs = (head.match(/charset=([\w-]+)/gi) || []).pop();
  cs = cs ? cs.split('=')[1] : (buf.slice(0, 2048).toString('latin1').match(/charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  try { return { url: finalUrl, html: new TextDecoder(cs).decode(buf) }; } catch { return { url: finalUrl, html: buf.toString('utf8') }; }
}
const clean = (s) => String(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&emsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s+/g, ' ').trim();
const links = (base, html) => [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => {
  let href = m[1].trim();
  if (/^(javascript|mailto|tel|#)/i.test(href)) return null;
  try { href = new URL(href, base).href.split('#')[0]; } catch { return null; }
  return { href, text: clean(m[2]), ctx: clean(html.slice(m.index, m.index + 400)) };
}).filter(Boolean);

// 日付（2027年1月8日／令和9年1月8日／2027/1/8）を ISO にする
const DATE = /(令和|R)\s*(\d{1,2}|元)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日|(20\d\d)\s*[年/.]\s*(\d{1,2})\s*[月/.]\s*(\d{1,2})\s*日?/g;
const iso = (m) => {
  const y = m[1] ? 2018 + (m[2] === '元' ? 1 : +m[2]) : +m[5];
  const mo = +(m[3] || m[6]); const d = +(m[4] || m[7]);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
};
// 「募集期間 …〜 締切」の、期間・期限・締切・必着のあと200字にある日付のうち、いちばん遅いもの
function deadlineOf(text) {
  let best = '';
  for (const lab of text.matchAll(/(募集期間|意見募集期間|実施期間|公募期間|意見提出期間|受付期間|提出期限|提出期間|意見の?提出期限|締切|締め切り|必着|期限)/g)) {
    for (const m of text.slice(lab.index, lab.index + 200).matchAll(DATE)) { const d = iso(m); if (d && d > best) best = d; }
  }
  return best;
}
const titleOf = (html, fallback) => {
  const h = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const t = clean(h).replace(/\s*[|｜–-]\s*[^|｜]*$/, '').trim();
  const dated = /^(令和\d+年|20\d\d年|20\d\d[./]\d)/.test(fallback || ''); // 一覧の「日付 分類 題名」のようなリンクの文字は、題名には使わない
  return (fallback && fallback.length >= 8 && !dated ? fallback : t || fallback || '').slice(0, 200);
};

async function candidates(s) {
  const out = new Map();
  const add = (l, needKw) => {
    if (SKIP.test(l.text) || l.text.length < 6 || /\.(pdf|docx?|xlsx?)$/i.test(l.href)) return;
    const kw = KW.test(l.text) || KW.test(decodeURIComponent(l.href));
    if (needKw ? !kw : !(kw || (LISTLINK.test(l.text) && new RegExp(DATE.source).test(l.ctx)))) return;
    out.set(l.href, { text: l.text, score: (kw ? 2 : 0) + (/案/.test(l.text) ? 1 : 0) });
  };
  if (s.kind === 'rss') { // RSS・RDF の項目のうち、題名に「意見募集」などがあるもの
    const x = await getText(s.url);
    for (const it of feedItems(x.html)) if (KW.test(it.title) && !SKIP.test(it.title) && it.title.length >= 6) out.set(it.url, { text: it.title, score: 2 });
    return [...out.entries()].slice(0, MAX_DETAIL).map(([u, v]) => [u, v.text]);
  }
  const page = await getText(s.url);
  const ls = links(page.url, page.html);
  if (s.kind === 'list') {
    ls.forEach((l) => add(l, false));
    out.set(page.url, { text: '', score: 9 });
  } else {
    ls.forEach((l) => add(l, true));
    const host = new URL(page.url).host;
    const pages = [...new Set(ls.filter((l) => NEWS.test(l.text) && new URL(l.href).host === host).map((l) => l.href))].slice(0, 3);
    for (const u of pages) { await sleep(1500); try { const p = await getText(u); links(p.url, p.html).forEach((l) => add(l, true)); } catch { /* 開けない一覧は飛ばす */ } }
  }
  return [...out.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, MAX_DETAIL).map(([u, v]) => [u, v.text]);
}

async function main() {
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
  const dry = process.argv.includes('--dry');
  const sources = JSON.parse(fs.readFileSync(path.join(__dirname, 'pubcom-other-sources.json'), 'utf8')).filter((s) => !only || s.org.includes(only));
  const now = db.today();
  const items = db.load();
  const before = items.length;
  const found = [];
  for (const s of sources) {
    let n = 0;
    try {
      for (const [url, text] of await candidates(s)) {
        await sleep(1500);
        let p; try { p = await getText(url); } catch { continue; }
        const body = clean(p.html);
        // 一覧ページの中に、見出しごとに案件が並んでいるとき（見出し ＝ 題名。見出しのあとの本文から締切を読む）
        if (url === s.url || !text) {
          const parts = p.html.split(/(?=<h[23][ >])/i).slice(1);
          let inPage = 0;
          for (const part of parts) {
            const head = clean((part.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i) || [])[1] || '');
            const dl = deadlineOf(clean(part));
            if (head.length >= 8 && !SKIP.test(head) && KW.test(head + clean(part).slice(0, 300)) && dl && dl >= now && !/^(意見募集|パブリックコメント)(中の案件.*)?$/.test(head)) {
              found.push({ org: s.org, title: head.slice(0, 200), url: `${p.url}#i${++inPage}`, deadline: dl }); n++;
              if (!dry) db.upsert(items, { source: 'other-page', level: 'その他', pref: '', org: s.org, title: head.slice(0, 200), url: `${p.url}#i${inPage}`, deadline: dl }, now);
            }
          }
          if (inPage) continue;
        }
        const deadline = deadlineOf(body);
        if (!deadline || deadline < now) continue;
        const title = titleOf(p.html, text);
        if (!title || SKIP.test(title) || !(KW.test(body) || KW.test(title))) continue;
        found.push({ org: s.org, title, url: p.url, deadline });
        n++;
        if (!dry) db.upsert(items, { source: 'other-page', level: 'その他', pref: '', org: s.org, title, url: p.url, deadline }, now);
      }
      console.log(`${s.org}：${n}件`);
    } catch (e) { console.log(`${s.org}：読めませんでした（${e.message}）`); }
    await sleep(1500);
  }
  if (!dry) { db.save(items); const out = db.exportAll(now); console.log(`台帳に${items.length - before}件を足しました（台帳 ${out.items.length}件、募集中 ${out.open.items.length}件）`); }
  else found.forEach((f) => console.log(`${f.org}｜${f.title.slice(0, 50)}｜${f.deadline}｜${f.url}`));
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { deadlineOf, clean, getText, links, candidates };
