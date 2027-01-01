#!/usr/bin/env node
// pubcom_url がない自治体の「意見募集・パブリックコメント」一覧ページを、pubcom-find-deep.js（リンクをたどる方法）とは別の方法で探す。
//   node scripts/intake/pubcom-find-alt.js [--limit N] [--skip N] [--out FILE]
// 方法：(1) robots.txt / sitemap.xml の URL から (2) 公式サイトの内検索（よくある検索欄の URL）の結果から (3) よくある一覧のパス から
// 候補を作り、実際に開いて、題名に語があり個別案件でないものだけ「確認」にする。推測した URL は開いて確かめるまで採用しない。
// 結果の status：found（開いて一覧と確かめた）／unverified（サイトが開けず確かめられなかった＝未確認）／unknown（開けたが見つからなかった＝不明）
// 開くのは HTML・XML のテキストだけ（画像・動画・フォント・スクリプトは取りに行かない）。書くのは --out だけ。
'use strict';
const fs = require('fs');
const path = require('path');
const { page: pageSlow, host } = require('../roster/roster-find-deep.js');
// 404・403 など「ない」と返ったものは curl で取り直さず即あきらめる（推測パスの大半は 404 なので、取り直すと遅い）
async function page(url) {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(url, { method: 'HEAD', signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)' } });
    clearTimeout(t);
    if (r.status === 404 || r.status === 410) return null;
  } catch { /* HEAD が通らないサイトは本取得に進む */ }
  return pageSlow(url);
}

const DATA = path.join(__dirname, '..', '..', 'site', 'data');
const today = () => new Date().toISOString().slice(0, 10);
const PC = /パブリック・?コメント|パブコメ|意見募集|意見公募|意見提出手続|意見を募集/;
const NOT = /結果|終了|実施状況|過去|アーカイブ|意見箱|ご意見・ご要望|市長への|ご意見をお聞かせ|お問い合わせ/;
const head = (t) => t.replace(/&nbsp;/g, ' ').replace(/\s*[|｜\-／/–]\s*[^|｜\-／/–]*$/, '').trim();
const isListing = (p) => p && PC.test(p.title) && !NOT.test(head(p.title)) && head(p.title).length <= 22;
const PATHS = ['/pubcom/', '/public-comment/', '/publiccomment/', '/pubcom.html', '/iken/', '/shisei/pubcom/',
  '/ikenboshu/'];
const SEARCH = ['/search/?q=', '/search?q=', '/?s=', '/search?keyword=', '/search/?keyword='];
const Q = encodeURIComponent('パブリックコメント');

async function text(url) { // sitemap 等の XML/テキストは page() が links しか返さないので fetch で取る
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)' } });
    clearTimeout(t);
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > 5e6 ? null : b.toString('utf8');
  } catch { return null; }
}

async function find(r) {
  const base = r.top_url;
  let origin; try { origin = new URL(base).origin; } catch { return { status: 'unverified', why: 'top_url なし' }; }
  const h = host(origin);
  const top = await page(origin + '/');
  if (!top) return { status: 'unverified', why: 'トップページが開けなかった' };
  const seen = new Set();
  let opened = 1;
  const tryOpen = async (u, how) => {
    if (seen.has(u) || opened >= 40) return null;
    seen.add(u);
    const p = await page(u); opened++;
    if (p && host(p.url) === h && isListing(p)) return { url: p.url, title: head(p.title).slice(0, 100), how };
    return p && host(p.url) === h ? p : null;
  };
  // (1) sitemap
  const sm = new Set();
  const robots = await text(origin + '/robots.txt');
  for (const m of (robots || '').matchAll(/^sitemap:\s*(\S+)/gim)) sm.add(m[1]);
  sm.add(origin + '/sitemap.xml');
  const urls = [];
  for (const s of [...sm].slice(0, 3)) {
    const x = await text(s); if (!x) continue;
    const locs = [...x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    for (const l of locs.slice(0, 4)) if (/\.xml$/i.test(l) && /sitemap/i.test(l)) { const y = await text(l); if (y) urls.push(...[...y.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1])); }
    urls.push(...locs);
  }
  const KEY = /pubcom|public[-_]?comment|pabukome|iken[-_]?(boshu|bosyu)|ikenbosyu|ikenboshu|kobo.*iken|iken.*kobo/i;
  for (const u of [...new Set(urls)].filter((u) => KEY.test(u) && host(u) === h).slice(0, 6)) {
    const g = await tryOpen(u, 'sitemap'); if (g && g.how) return { status: 'found', ...g, opened };
  }
  // (2) 公式サイトの内検索
  for (const s of SEARCH) {
    const res = await page(origin + s + Q); opened++;
    if (!res || host(res.url) !== h) continue;
    const cands = res.links.filter((l) => host(l.href) === h && PC.test(l.text) && !NOT.test(l.text) && l.text.length <= 30).slice(0, 4);
    for (const c of cands) { const g = await tryOpen(c.href, 'site-search'); if (g && g.how) return { status: 'found', ...g, opened }; }
    if (cands.length || res.links.length > 20) break; // 検索欄が効いた URL はこれ以上試さない
  }
  // (3) よくあるパス
  for (const p of PATHS) { const g = await tryOpen(origin + p, 'common-path'); if (g && g.how) return { status: 'found', ...g, opened }; }
  return { status: 'unknown', why: 'サイトは開けたが、サイトマップ・サイト内検索・よくあるパスのどれでも一覧ページが見つからなかった', opened };
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const limit = Number(arg('--limit', 600)), skip = Number(arg('--skip', 0));
  const outFile = arg('--out', '/tmp/pubcom-alt.json');
  const rows = fs.readFileSync(path.join(DATA, 'intake', 'yobo.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  const queue = rows.filter((r) => !r.pubcom_url && !res[r.id]).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(skip, skip + limit);
  console.error(`${queue.length} 件を探す`);
  await Promise.all(Array.from({ length: 24 }, async () => {
    for (let r; (r = queue.shift());) {
      const hit = await find(r);
      res[r.id] = { ...hit, checked_at: today() };
      console.error(r.id, hit.status, hit.url || '');
      fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
    }
  }));
  const c = {}; for (const v of Object.values(res)) c[v.status] = (c[v.status] || 0) + 1;
  console.error(JSON.stringify(c));
}
if (require.main === module) main();
