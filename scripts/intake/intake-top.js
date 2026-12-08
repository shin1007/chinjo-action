#!/usr/bin/env node
// 議会・自治体のトップページの URL（top_url）を受け付け方のデータベース（site/data/intake/）に足す。
//   node scripts/intake/intake-top.js yobo|chinjo [--apply] [--limit N]
// yobo：自治体（都道府県庁・市区町村役場）のトップ。出どころは site/data/sites.js の公式サイト（Wikidata P856）。
//       実際に開いて、ページの題名に自治体名があるものだけ official_site・confirmed で足す（題名を quote にする）。
// chinjo：議会のトップ。候補を順に開き、題名に「議会」があって同じ自治体のサイトにあるものだけ足す。
//   1. sites.js の議会のページ（案内ページがないときだけ入っているもの）  2. 案内ページのある場所から上の階層（/gikai/ など）
//   3. 自治体のトップページにある「議会」のリンク
// 開いた結果は scratchpad ではなく scripts/.intake-cache/top/ に置く（.gitignore 済み）。--apply なしは数えるだけ。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.join(ROOT, 'site', 'data');
const CACHE = path.join(__dirname, '..', '.intake-cache', 'top');
const today = new Date().toISOString().slice(0, 10);

const readJsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const writeJsonl = (f, rows) => fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const keyOf = (r) => (r.level === 'pref' ? '@' : r.name);
const slug = (id) => id.replace(/[\\/:*?"<>|]/g, '_');

// リンクを取り直す（intake-fetch.js の get はフォーム系のリンクだけ残すので、ここでは全部のリンクを読む）
async function open(url) {
  const f = path.join(CACHE, slug(url) + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  let out;
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    const buf = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get('content-type') || '';
    if (!/html/i.test(ct) && ct) { out = { status: r.status, finalUrl: r.url, error: ct }; } else {
      const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
      let html;
      try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
      const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      const title = strip((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
      const links = [];
      for (const [, h, tx] of html.matchAll(/<a\s[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        try { links.push({ href: new URL(h, r.url).href, text: strip(tx).slice(0, 60) }); } catch { /* 読めないリンクは捨てる */ }
      }
      out = { status: r.status, finalUrl: r.url, title, links: links.slice(0, 400) };
    }
  } catch (e) {
    out = { status: 0, error: String((e.cause && e.cause.code) || e.name || e) };
  } finally { clearTimeout(t); }
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(out));
  return out;
}

const sameSite = (a, b) => {
  const reg = (u) => new URL(u).host.replace(/^www\./, '').split('.').slice(-3).join('.');
  try { return reg(a) === reg(b); } catch { return false; }
};
const okTitle = (title, re) => !!title && re.test(title.normalize('NFKC'));

async function topOfMunicipality(r, site) {
  const url = site[0];
  const p = await open(url);
  if (p.status >= 400 || p.status === 0 || p.error) return { fail: p.error || p.status };
  // 題名に自治体名（「県」「市」などを除いた名前でもよい）があること
  const base = r.name.replace(/[都道府県市区町村]$/, '');
  if (!okTitle(p.title, new RegExp(base.replace(/^.*郡/, '').replace(/[ヶケ]/g, '[ヶケ]')))) return { fail: `題名に名前がない：${p.title}`, page: p };
  return { url: p.finalUrl && sameSite(p.finalUrl, url) ? p.finalUrl : url, title: p.title };
}

// 議会のトップらしさ：リンクの文字が「議会」「○○議会」「議会トップ」など。事務局・議員名簿・会議録などは除く
const COUNCIL_TEXT = /^(?:.{0,10}議会|.{1,6}[市町村県道府]会|議会(?:トップ|ホーム)(?:ページ)?|.{0,10}議会(?:トップ|ホーム)(?:ページ)?)$/;
async function topOfCouncil(r, site, row) {
  const cands = [];
  if (site[2]) cands.push(site[2]);
  const pu = row.page_url || site[1];
  if (pu) {
    const u = new URL(pu);
    const segs = u.pathname.split('/').filter(Boolean);
    // /gikai/html/seigan.html → /gikai/ ・ /council/6300/d052622.html → /council/ など、議会らしい階層まで上がる
    const i = segs.findIndex((s) => /gikai|shikai|council|assembly|giin|chogikai|sigikai|shigikai|kengikai|mgikai/i.test(s));
    if (i >= 0) cands.push(`${u.origin}/${segs.slice(0, i + 1).join('/')}/`);
    if (!sameSite(pu, site[0]) || /gikai|council|assembly/i.test(u.host)) cands.push(`${u.origin}/`);
  }
  const home = await open(site[0]);
  if (home.links) {
    const base = r.name.replace(/[都道府県市区町村]$/, '');
    const hits = home.links.filter((l) => COUNCIL_TEXT.test(l.text.normalize('NFKC')) && !/\.pdf$/i.test(l.href));
    // 自分の名前の議会（「札幌市議会」）か、ただの「議会」を先に
    hits.sort((a, b) => (b.text.includes(base) ? 1 : 0) - (a.text.includes(base) ? 1 : 0) || a.text.length - b.text.length);
    for (const l of hits.slice(0, 3)) cands.push(l.href);
  }
  const seen = new Set();
  for (const c of cands) {
    if (seen.has(c)) continue;
    seen.add(c);
    const p = await open(c);
    if (p.status >= 400 || p.status === 0 || p.error) continue;
    // 題名に「議会」があること。案内ページ（陳情の手引きなど）は除く
    if (okTitle(p.title, /議会|[市町村県道府]会/) && !/陳情|請願|傍聴|会議録|議員名簿|検索/.test(p.title)) {
      const finalUrl = p.finalUrl || c;
      return { url: finalUrl, title: p.title };
    }
  }
  return { fail: '候補なし' };
}

async function main() {
  const args = process.argv.slice(2);
  const kind = args[0];
  if (!['chinjo', 'yobo'].includes(kind)) { console.error('使い方: node scripts/intake/intake-top.js yobo|chinjo [--apply] [--limit N]'); process.exit(1); }
  const apply = args.includes('--apply');
  const lim = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;
  global.window = {};
  require(path.join(DATA, 'sites.js'));
  const file = path.join(DATA, 'intake', `${kind}.jsonl`);
  const rows = readJsonl(file);
  // --from <file.tsv>：WebSearch などで見つけた「id<TAB>URL」の一覧。開いて題名を確かめたものだけ足す
  if (args.includes('--from')) {
    const pairs = fs.readFileSync(args[args.indexOf('--from') + 1], 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
    let ok = 0;
    for (const [id, url] of pairs) {
      const r = rows.find((x) => x.id === id);
      const p = await open(url);
      const base = r && r.name.replace(/[都道府県市区町村]$/, '').replace(/^.*郡/, '');
      // 議会のトップは、題名に「議会」がなくても、議会らしい階層（/gikai/ など）の直下の入口で、題名に自治体名があればよい
      const dirTop = (() => { try { const u = new URL(p.finalUrl || url); const segs = u.pathname.split('/').filter(Boolean).filter((x) => !/^index.(html?|php)$/i.test(x)); return segs.length === 1 && /gikai|council|assembly|giin|songikai|chogikai/i.test(segs[0]); } catch { return false; } })();
      const good = r && !p.error && p.status < 400 && p.status > 0 && (kind === 'yobo' ? okTitle(p.title, new RegExp(base.replace(/[ヶケ]/g, '[ヶケ]'))) : (okTitle(p.title, /議会|[市町村県道府]会/) || (dirTop && okTitle(p.title, new RegExp(base.replace(/[ヶケ]/g, '[ヶケ]'))))) && !/陳情|請願|傍聴|会議録|議員名簿|検索/.test(p.title));
      if (!good) { console.log('不採用', id, url, p.error || p.status, p.title); continue; }
      ok++;
      if (apply) {
        r.top_url = p.finalUrl || url;
        r.sources.push({ fields: ['top_url'], quote: p.title, url: r.top_url, checked_at: today, route: 'official_site', confidence: 'confirmed', from: 'intake-top.js --from' });
      }
    }
    if (apply) writeJsonl(file, rows);
    console.log(`${kind}: ${ok} / ${pairs.length} 件を足した${apply ? '' : '（数えただけ）'}`);
    return;
  }
  const todo = rows.filter((r) => !r.top_url).slice(0, lim);
  console.error(`${kind}: ${todo.length} 件`);
  const queue = todo.slice();
  const res = new Map();
  let done = 0;
  async function worker() {
    for (;;) {
      const r = queue.shift();
      if (!r) return;
      const site = (window.SITES[r.pref] || {})[keyOf(r)] || [];
      let out = { fail: 'sites.js にない' };
      if (site[0]) out = kind === 'yobo' ? await topOfMunicipality(r, site) : await topOfCouncil(r, site, r);
      res.set(r.id, out);
      if (++done % 100 === 0) console.error(`  ${done}/${todo.length}`);
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker));
  let ok = 0;
  const failed = [];
  for (const r of rows) {
    const o = res.get(r.id);
    if (!o) continue;
    if (o.url) {
      ok++;
      if (apply) {
        r.top_url = o.url;
        r.sources.push({ fields: ['top_url'], quote: o.title, url: o.url, checked_at: today, route: 'official_site', confidence: 'confirmed', from: 'intake-top.js' });
      }
    } else failed.push(`${r.id}\t${o.fail}`);
  }
  if (apply) writeJsonl(file, rows);
  console.log(`${kind}: 足せた ${ok} / 足せなかった ${failed.length}${apply ? '（書き込み済み）' : '（数えただけ）'}`);
  fs.writeFileSync(path.join(CACHE, `failed-${kind}.tsv`), failed.join('\n'));
}
if (require.main === module) main();
