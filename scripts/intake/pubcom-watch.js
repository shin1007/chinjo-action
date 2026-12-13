#!/usr/bin/env node
// 意見募集（パブリックコメント）のページを週1回見て、前回との差分から、新しく載った案件を拾う（RSS がない自治体の分）。
//   node scripts/intake/pubcom-watch.js [--limit N] [--only 都道府県/市区町村]
// 読むもの：site/data/intake/yobo.jsonl の pubcom_url（RSS がある自治体＝site/data/pubcom-feeds.json は除く）
// 前回の記録：site/data/state/pubcom-seen.json（各ページで見たリンク）
// 書くもの：site/data/state/pubcom-open.json（いま募集中と読み取れた案件。締切が今日以降のもの）。api/local-public-comments.js が読む
// 自治体には連絡しない。1ページを週1回開くだけ（User-Agent に用途を書く）。
'use strict';
const fs = require('fs'), path = require('path');
const api = require('../../api/local-public-comments.js');
const ROOT = path.join(__dirname, '..', '..');
const SEEN = path.join(ROOT, 'site/data/state/pubcom-seen.json');
const db = require('./pubcom-db.js');
const feeds = require('../../site/data/pubcom-feeds.json');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const limit = +arg('--limit', 99999), only = arg('--only', '');
const MAX_LINKS = 30; // 1ページから覚える案件らしいリンクの数
const MAX_INDEX = 3; // 1ページから開く、案件の一覧のページの数
const MAX_CHILD = 8; // 一覧のページ1つから読む案件の数
// 案件ではなく、案件の一覧のページの題名（台帳の除外の規則 GENERIC と、「募集中・実施中・令和N年度・今年度」）
const CASE_WORD = /（案）|\(案\)|素案|計画|条例|方針|プラン|ビジョン|指針|改正|改定|について/; // 個々の案件の題名にある語
const isIndex = (t) => db.GENERIC.test(t) || (/募集中|実施中|(?:令和\d+|\d{4})年度|今年度|現在/.test(t) && !CASE_WORD.test(t));
const PAST_YEAR = /令和[1-7]年度|平成|昨年度|過去|前年度/; // 終わった年度の一覧は開かない
const UA = 'chinjo-action (weekly public comment check; https://chinjo-action.vercel.app)';
const strip = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function getList(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
    if (!r.ok) return { err: 'HTTP ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer()); const ct = r.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html; try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    const host = new URL(r.url).host;
    const links = [];
    for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      let u; try { u = new URL(m[1], r.url); } catch { continue; }
      if (!/^https?:$/.test(u.protocol) || u.host !== host || /\.(pdf|docx?|xlsx?|zip|jpe?g|png)$/i.test(u.pathname)) continue;
      const title = strip(m[2]).slice(0, 120);
      if (title.length >= 8 && api.IS_CASE.test(title) && !api.NOT_CASE.test(title)) links.push({ url: u.href, title });
    }
    return { links };
  } catch (e) { return { err: String(e.name || e) }; }
}
(async () => {
  const rows = fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
    .filter((r) => r.pubcom_url && !(r.id in feeds) && (!only || r.id === only))
    .sort((a, b) => (b.population || 0) - (a.population || 0)).slice(0, limit);
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const seen = read(SEEN, { pages: {} });
  const now = api.today(); const t = now;
  // 募集中として覚えている案件は、台帳（site/data/pubcom/items.jsonl）から読む
  const ledger = db.load();
  const open = { items: {} };
  for (const x of ledger) if (x.source === 'local-page' && x.org_id) (open.items[x.org_id] ||= []).push({ title: x.title, url: x.url, deadline: x.deadline, first_seen: x.first_seen });
  let i = 0, errs = 0, fresh = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const p = await getList(r.pubcom_url);
      if (p.err) { errs++; continue; }
      const old = seen.pages[r.id] || {};
      const nextSeen = {};
      const list = [];
      // 1段下：リンクの題名が一覧型（「意見募集中の案件」「令和8年度パブリック・コメント」など）のときは、案件ではなく案件の一覧のページ。
      // 開いて、中の案件リンクを同じ方法で読む（深さ2まで。1ページにつき一覧のページは3つ、そこから案件は8件まで）
      const top = p.links.slice(0, MAX_LINKS);
      const idx = top.filter((l) => isIndex(l.title));
      const rest = top.filter((l) => !isIndex(l.title));
      const children = [];
      for (const ix of idx.filter((l) => !PAST_YEAR.test(l.title)).slice(0, MAX_INDEX)) {
        const c = await getList(ix.url);
        if (c.err) continue;
        for (const l of c.links.filter((x) => !isIndex(x.title) && x.url !== ix.url && x.url !== r.pubcom_url).slice(0, MAX_CHILD)) children.push(l);
      }
      for (const l of idx) { nextSeen[l.url] = old[l.url] || { t: l.title, s: now, ok: 1 }; } // 一覧のページ自体は案件として読まない
      for (const l of [...rest, ...children.filter((c) => !rest.some((x) => x.url === c.url))]) {
        const prev = old[l.url];
        nextSeen[l.url] = prev || { t: l.title, s: now };
        // 前回なかったもの（新しく載った案件）と、締切が読めなかったもの（最大4週まで、読み取りを直したあとや、案件ページに期間が載ったあとのため）
        if (!prev || (!prev.ok && (prev.r || 0) < 4)) list.push(l);
      }
      seen.pages[r.id] = nextSeen;
      // 募集中として覚えているもの：締切が過ぎたら落とす
      const keep = ((open.items[r.id]) || []).filter((x) => /^\d{4}-/.test(x.deadline) && x.deadline >= t);
      const have = new Set(keep.map((x) => x.url));
      for (const l of list) {
        if (have.has(l.url)) continue;
        const deadline = api.findDeadline(l.title) || api.findDeadline(await api.pageText(l.url));
        const e = nextSeen[l.url];
        if (deadline) e.ok = 1; else e.r = (e.r || 0) + 1;
        if (deadline && deadline >= t) { keep.push({ title: l.title, url: l.url, deadline, first_seen: e.s }); fresh++; }
      }
      for (const x of keep) db.upsert(ledger, { source: 'local-page', ...db.fromOrgId(r.id), org_id: r.id, title: x.title, url: x.url, deadline: x.deadline, first_seen: x.first_seen }, now);
      if (i % 50 === 0) console.error(i + '/' + rows.length);
    }
  }));
  const ord = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  seen.pages = ord(seen.pages);
  fs.writeFileSync(SEEN, JSON.stringify(seen));
  db.save(ledger);
  const out = db.exportAll(now); // 公開用のファイル（pubcom/open.json・state/pubcom-open.json）も、台帳から作り直す
  console.log('調べた', rows.length, '開けず', errs, '新しく募集中と読めた案件', fresh, '募集中の案件', out.open.items.length);
})();
