#!/usr/bin/env node
// 意見募集（パブリックコメント）の案内ページ（一覧）がない自治体の、新着情報・お知らせ欄から、募集中の案件を拾う（#1103）。
//   node scripts/intake/pubcom-news.js [--limit N] [--only 都道府県/市区町村]
// 読むもの：site/data/intake/yobo.jsonl のうち、pubcom_url がなく top_url がある自治体（RSS がある自治体＝site/data/pubcom-feeds.json は除く）
//   1. トップページ（top_url）を開き、RSS（<link rel="alternate" type="application/rss+xml"> など）があれば RSS を読む
//   2. site/data/pubcom-news-index.json にその自治体の「新着お知らせ一覧」があれば、それも読む。RSS がなければ、トップページと、そこからたどれる「新着情報」「お知らせ」の一覧のページ（2つまで）のリンクを読む
//   3. 題名に「パブリックコメント」「意見募集」「意見公募」などがあるお知らせだけを開き、案件のページの募集期間から締切を読む
//   4. 締切が今日以降と読めたものだけを、案件の台帳（site/data/pubcom/items.jsonl、source: local-news）に入れる。締切が読めないものは入れない
// 前回の記録：site/data/state/pubcom-news-seen.json（自治体ごとに、見たお知らせのリンク・開けなかった理由・pubcom_url の候補）
//   - 前回なかったお知らせと、締切が読めなかったお知らせ（4週まで）だけを開く
//   - 開けなかった自治体（403 のボット拒否など）は理由と日を残し、4週のあいだは開き直さない
//   - お知らせの「意見募集」などの分類の一覧のページが見つかった自治体は、pubcom_url の候補として cand に残す（本文を人が確かめてから yobo.jsonl に入れる）
// 自治体には連絡しない。1自治体あたり週1回、トップページと一覧のページ2つまで、お知らせは5件まで開く（User-Agent に用途を書く）。
'use strict';
const fs = require('fs');
const path = require('path');
const api = require('../../api/local-public-comments.js');
const db = require('./pubcom-db.js');

const ROOT = path.join(__dirname, '..', '..');
const SEEN = path.join(ROOT, 'site/data/state/pubcom-news-seen.json');
const UA = 'chinjo-action (weekly public comment check; https://chinjo-action.vercel.app)';
const MAX_NEWS_PAGES = 2; // トップページから開く、新着情報・お知らせの一覧のページの数
const MAX_CASES = 5; // 1自治体から開くお知らせの数
const RETRY_DAYS = 28; // 開けなかった自治体を開き直すまでの日数
const MAX_RETRY = 4; // 締切が読めなかったお知らせを読み直す回数

// 意見募集のお知らせらしい題名（結果の公表・予告などは除く）
const IS_NOTICE = /パブリック・?コメント|意見募集|意見公募|意見を募集|ご意見を募集|ご意見をお聞かせ|(?:町民|市民|区民|村民|県民)コメント/;
const NOT_NOTICE = /結果|終了しました|実施結果|ご意見と回答|寄せられた|予告|過去/;
// 新着情報・お知らせの一覧のページへのリンクの題名
const IS_NEWS_INDEX = /^(?:新着情報|新着|お知らせ|お知らせ一覧|新着情報一覧|新着一覧|ニュース|新着のお知らせ|新着情報をもっと見る|お知らせをもっと見る|一覧を見る|もっと見る|すべての新着|新着情報の一覧|過去の新着情報)/;
// お知らせの分類の一覧のページ（pubcom_url の候補）。リンクの題名がこれだけのもの
const IS_CATEGORY = /^(?:パブリック・?コメント(?:（意見公募）|（意見募集）)?|意見募集|意見公募|パブリック・?コメント制度|パブリック・?コメント手続)$/;

const strip = (s) => String(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const decodeXml = (v) => String(v || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();

// ページの HTML から、同じサイトの中のリンク（url・題名）を取り出す
function linksOf(html, base) {
  let host;
  try { host = new URL(base).host; } catch { return []; }
  const out = [];
  for (const m of String(html).matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u;
    try { u = new URL(m[1].replace(/&amp;/g, '&'), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || u.host !== host || /\.(pdf|docx?|xlsx?|zip|jpe?g|png|gif)$/i.test(u.pathname)) continue;
    const title = strip(m[2]).slice(0, 120);
    if (title) out.push({ url: u.href, title });
  }
  return out;
}

// トップページの <head> の RSS・Atom の URL
function feedsOf(html, base) {
  const out = [];
  for (const m of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel=["']?alternate/i.test(tag) || !/type=["']?application\/(?:rss|atom)\+xml/i.test(tag)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    try { out.push(new URL(href.replace(/&amp;/g, '&'), base).href); } catch { /* 読めない URL は飛ばす */ }
  }
  return [...new Set(out)];
}

// RSS・Atom の項目（題名・URL）
function feedItems(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const body = m[2];
    const title = decodeXml((body.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i) || [])[1]);
    let url = decodeXml((body.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i) || [])[1]);
    if (!url) url = decodeXml((body.match(/<link\b[^>]*href=["']([^"']+)["']/i) || [])[1]);
    if (title && /^https?:\/\//i.test(url)) out.push({ url, title: strip(title).slice(0, 120) });
  }
  return out;
}

const isNotice = (l) => l.title.length >= 6 && IS_NOTICE.test(l.title) && !NOT_NOTICE.test(l.title) && !db.GENERIC.test(l.title);
const isNewsIndex = (l) => IS_NEWS_INDEX.test(l.title);
const isCategory = (l) => IS_CATEGORY.test(l.title);

async function get(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
    if (!r.ok) return { err: `HTTP ${r.status}` };
    const buf = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/(?:<meta[^>]+charset=["']?|encoding=["'])([\w-]+)/i) || [])[1] || 'utf-8';
    let text;
    try { text = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { text = buf.toString('utf8'); }
    return { url: r.url, text };
  } catch (e) { return { err: String(e.name || e) }; }
}

// 1自治体分：お知らせの候補（題名・URL）と、pubcom_url の候補を集める
// Muse の返事から確かめた「新着お知らせ一覧」のページ（pubcom-news-index-check.js が作る。自治体id → URL）
const NEWS_INDEX = (() => { try { return require('../../site/data/pubcom-news-index.json'); } catch { return {}; } })();

async function collect(r) {
  let top = r.top_url ? await get(r.top_url) : { err: 'top_url がない' };
  // トップページが開けなくても、確かめた新着一覧（pubcom-news-index.json）があれば、それを読む
  if (top.err) { if (!NEWS_INDEX[r.id]) return { err: top.err }; top = { url: NEWS_INDEX[r.id], text: '' }; }
  const found = [];
  const cand = [];
  const add = (list) => {
    for (const l of list) {
      if (isNotice(l) && !found.some((x) => x.url === l.url)) found.push(l);
      if (isCategory(l) && !cand.includes(l.url)) cand.push(l.url);
    }
  };
  const feeds = feedsOf(top.text, top.url);
  let via = 'page';
  for (const f of feeds.slice(0, 2)) {
    const x = await get(f);
    if (x.err) continue;
    const items = feedItems(x.text);
    if (items.length) { via = 'rss'; add(items); }
  }
  const links = linksOf(top.text, top.url);
  add(links);
  if (NEWS_INDEX[r.id] && (NEWS_INDEX[r.id] !== top.url || !top.text)) {
    const x = await get(NEWS_INDEX[r.id]);
    if (!x.err) { const items = feedItems(x.text); add(items.length ? items : linksOf(x.text, x.url)); } // RSS の URL でも読める
  }
  if (via !== 'rss') {
    const idx = links.filter(isNewsIndex).filter((l, i, a) => a.findIndex((y) => y.url === l.url) === i).slice(0, MAX_NEWS_PAGES);
    for (const l of idx) {
      const x = await get(l.url);
      if (!x.err) add(linksOf(x.text, x.url));
    }
  }
  return { found, cand, via };
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const limit = +arg('--limit', 99999);
  const only = arg('--only', '');
  const feedsJson = require('../../site/data/pubcom-feeds.json');
  const rows = fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
    .filter((r) => !r.pubcom_url && (r.top_url || NEWS_INDEX[r.id]) && !(r.id in feedsJson) && (!only || r.id === only))
    .sort((a, b) => (b.population || 0) - (a.population || 0)).slice(0, limit);
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const seen = read(SEEN, { orgs: {} });
  const now = api.today();
  const ledger = db.load();
  let i = 0; let errs = 0; let skipped = 0; let fresh = 0; let opened = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const old = seen.orgs[r.id] || {};
      if (old.err && !NEWS_INDEX[r.id] && old.err_at && (Date.parse(now) - Date.parse(old.err_at)) / 86400000 < RETRY_DAYS) { skipped++; continue; }
      const c = await collect(r);
      if (c.err) { errs++; seen.orgs[r.id] = { ...old, err: c.err, err_at: now }; continue; }
      const links = { ...(old.links || {}) };
      const todo = [];
      for (const l of c.found) {
        const prev = links[l.url];
        if (!prev) links[l.url] = { t: l.title, s: now };
        if (!prev || (!prev.ok && (prev.r || 0) < MAX_RETRY)) todo.push(l);
      }
      for (const l of todo.slice(0, MAX_CASES)) {
        const e = links[l.url];
        const deadline = api.findDeadline(l.title) || api.findDeadline(await api.pageText(l.url));
        opened++;
        if (deadline) e.ok = 1; else e.r = (e.r || 0) + 1;
        if (deadline && deadline >= now) {
          db.upsert(ledger, { source: 'local-news', ...db.fromOrgId(r.id), org_id: r.id, title: l.title, url: l.url, deadline, first_seen: e.s }, now);
          fresh++;
        }
      }
      // 見たリンクは、お知らせ欄から消えたら（今回の found にないもの）1年で忘れる
      for (const [u, e] of Object.entries(links)) if (!c.found.some((x) => x.url === u) && (Date.parse(now) - Date.parse(e.s)) / 86400000 > 365) delete links[u];
      seen.orgs[r.id] = { via: c.via, checked: now, links, ...(c.cand.length ? { cand: c.cand } : {}) };
      if (i % 50 === 0) console.error(`${i}/${rows.length}`);
    }
  }));
  seen.orgs = Object.fromEntries(Object.entries(seen.orgs).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(SEEN, JSON.stringify(seen, null, 1) + '\n');
  db.save(ledger);
  const out = db.exportAll(now);
  const cands = Object.entries(seen.orgs).filter(([, o]) => o.cand).length;
  console.log('ニュース欄を調べた', rows.length - skipped, '開けず', errs, '前回開けず飛ばした', skipped, 'お知らせを開いた', opened, '新しく募集中と読めた案件', fresh, 'pubcom_url の候補がある自治体', cands, '募集中の案件', out.open.items.length);
}

module.exports = { linksOf, feedsOf, feedItems, isNotice, isNewsIndex, isCategory };
if (require.main === module) main();
