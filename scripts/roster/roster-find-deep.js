#!/usr/bin/env node
// roster.json に URL がない議会を、公式サイトのリンクを最大3段たどって探し直す（roster-find.js の深掘り版）。
//   node scripts/roster/roster-find-deep.js [--limit N] [--skip N] [--out FILE]
// 人口の多い順。候補は「実際に開いて」議員名簿らしいか確かめたものだけ（推測 URL は作らない）。
// 開くのは HTML のテキストだけ（画像・動画・フォント・スクリプトは取りに行かない）。
// 結果は --out（既定 /tmp/roster-deep.json）に書くだけ。roster.json へは roster-apply-deep.js で足す。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.join(ROOT, 'site', 'data');
const ROSTER_FILE = path.join(DATA, 'roster.json');
const today = () => new Date().toISOString().slice(0, 10);

const GOOD = /議員(名簿|一覧|紹介|の紹介|の一覧|の名簿|プロフィール|情報|名|さん)|議会議員|市議会議員|町議会議員|村議会議員|区議会議員|県議会議員|所属議員|議員のご紹介|議員の皆さん/;
const BAD = /歴代|元議員|報酬|政務活動|資産|辞職|選挙|会議録|定数|請願|陳情|傍聴|視察|研修|条例|費用弁償|議員提出|議員派遣|議員連盟|議員バッジ|カレンダー|公職/;
const HUB = /議会|議員|市議|町議|村議|区議/;

// Node の fetch がプロキシ越しに失敗する環境では curl で取り直す（テキストだけ）
function curlGet(url) {
  try {
    const out = require('child_process').execFileSync('curl', ['-sL', '-m', '20', '-A', 'Mozilla/5.0 (compatible; petition-guide-checker)', '-H', 'Accept-Language: ja', '-w', '\n__CT__%{content_type}\n__URL__%{url_effective}', url], { maxBuffer: 8e6, stdio: ['ignore', 'pipe', 'ignore'] });
    const i = out.lastIndexOf(Buffer.from('\n__CT__'));
    const meta = out.subarray(i).toString().split('\n');
    return { buf: out.subarray(0, i), ct: (meta[1] || '').replace('__CT__', ''), url: (meta[2] || url).replace('__URL__', '') };
  } catch { return null; }
}
async function page(url) {
  const r0 = await page0(url);
  return r0 || pageCurl(url);
}
function parse(buf, ct, finalUrl) {
  const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  let html;
  try { html = new TextDecoder(/s(hift)?[-_]?jis|x-sjis|windows-31j/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
  const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
  const links = [...html.matchAll(/<a\s[^>]*href=["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, h, t]) => {
    try { return { href: new URL(h.replace(/&amp;/g, '&'), finalUrl).href, text: t.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, '$1').replace(/<[^>]+>/g, '').replace(/\s+/g, '').trim() }; } catch { return null; }
  }).filter((l) => l && /^https?:/.test(l.href) && !/\.(pdf|jpe?g|png|gif|zip|xlsx?|docx?)(\?|$)/i.test(l.href));
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ');
  return { url: finalUrl, title, links, text };
}
function pageCurl(url) {
  const g = curlGet(url);
  if (!g || !g.buf.length || !/html|xml|text/i.test(g.ct)) return null;
  return parse(g.buf, g.ct, g.url);
}
async function page0(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept': 'text/html', 'Accept-Language': 'ja' } });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || !/html|xml|text/i.test(ct)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 3e6) return null;
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html;
    try { html = new TextDecoder(/s(hift)?[-_]?jis|x-sjis|windows-31j/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const links = [...html.matchAll(/<a\s[^>]*href=["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, h, t]) => {
      try { return { href: new URL(h.replace(/&amp;/g, '&'), r.url).href, text: t.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, '$1').replace(/<[^>]+>/g, '').replace(/\s+/g, '').trim() }; } catch { return null; }
    }).filter((l) => l && /^https?:/.test(l.href) && !/\.(pdf|jpe?g|png|gif|zip|xlsx?|docx?)(\?|$)/i.test(l.href));
    const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ');
    return { url: r.url, title, links, text };
  } catch { return null; } finally { clearTimeout(timer); }
}

// 名簿ページらしさ：議員の語が多く、会派・政党名か氏名らしい並びと、ふりがなっぽい仮名がある
function looksLikeRoster(p) {
  if (!p) return false;
  const n = (p.text.match(/議員/g) || []).length;
  const kana = (p.text.match(/[\u3040-\u30ff]{3,}/g) || []).length;
  const party = /会派|無所属|公明|自民|共産|維新|立憲|国民|民主|新政|クラブ/.test(p.text);
  const names = (p.text.match(/[\u4e00-\u9fff]{1,3}[\s　]{1,3}[\u4e00-\u9fff]{1,3}/g) || []).length;
  return n >= 3 && (party || names >= 5) && kana >= 5;
}

const host = (u) => { try { return new URL(u).host; } catch { return ''; } };

async function find(starts) {
  const seen = new Set();
  let frontier = starts.filter(Boolean).map((u) => ({ u, d: 0 }));
  let opened = 0;
  const check = async (l) => {
    if (seen.has(l.href)) return null;
    seen.add(l.href);
    const q = await page(l.href);
    opened++;
    return looksLikeRoster(q) ? { url: q.url, title: (l.text || q.title).slice(0, 80), opened } : (q ? q : null);
  };
  while (frontier.length && opened < 40) {
    const nextF = [];
    for (const { u, d } of frontier) {
      if (seen.has(u)) continue;
      seen.add(u);
      const p = await page(u);
      opened++;
      if (!p) continue;
      if (GOOD.test(p.title) && !BAD.test(p.title) && looksLikeRoster(p)) return { url: p.url, title: p.title.slice(0, 80), opened };
      const good = p.links.filter((l) => GOOD.test(l.text) && !BAD.test(l.text) && l.text.length <= 30).slice(0, 5);
      for (const c of good) {
        const q = await check(c);
        if (q && q.url && q.title !== undefined && q.opened) return q;
        if (q && q.links) {
          for (const s of q.links.filter((l) => GOOD.test(l.text) && !BAD.test(l.text) && l.text.length <= 30).slice(0, 3)) {
            const z = await check(s);
            if (z && z.opened) return z;
          }
        }
      }
      if (d < 3) {
        const h = host(p.url);
        const hubs = p.links.filter((l) => HUB.test(l.text) && !BAD.test(l.text) && l.text.length <= 20 && (host(l.href) === h || /gikai|council|giseki|gsl-service|kaigiroku/.test(host(l.href))));
        for (const l of hubs.slice(0, 8)) nextF.push({ u: l.href, d: d + 1 });
      }
    }
    frontier = nextF;
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const limit = Number(arg('--limit', 60));
  const skip = Number(arg('--skip', 0));
  const outFile = arg('--out', '/tmp/roster-deep.json');
  global.window = {};
  require(path.join(DATA, 'sites.js'));
  const roster = JSON.parse(fs.readFileSync(ROSTER_FILE, 'utf8'));
  const rows = fs.readFileSync(path.join(DATA, 'intake', 'chinjo.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const todo = rows.filter((r) => !(roster[r.id] && roster[r.id].url)).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(skip, skip + limit);
  console.error(`${todo.length} 件を探す`);
  const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  const queue = [...todo];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let r; (r = queue.shift());) {
      const key = r.level === 'pref' ? '@' : r.name;
      const s = (window.SITES[r.pref] || {})[key] || [];
      const hit = await find([r.page_url, s[2], s[1], r.top_url, s[0]]);
      res[r.id] = hit ? { url: hit.url, title: hit.title, found_at: today() } : { url: null, tried_at: today() };
      console.error(r.id, hit ? hit.url : '-');
      fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
    }
  }));
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  console.error('found', Object.values(res).filter((v) => v.url).length, '/', Object.keys(res).length);
}
module.exports = { page, host };
if (require.main === module) main();
