#!/usr/bin/env node
// Muse の返事（result_all547.tsv）の8列目「新着お知らせ一覧URL」を開いて確かめ、読める一覧だけを site/data/pubcom-news-index.json（自治体id → URL）に入れる。
//   node scripts/intake/pubcom-news-index-check.js <result.tsv>
// 確かめること：開ける（HTTP 200）・自治体のサイト（top_url と同じ系統のホスト）の中・同じサイトへのリンクが10本以上ある一覧のページ。
// 入れたものは pubcom-news.js が、トップページのほかにこの一覧も読む。自治体には連絡しない。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const news = require('./pubcom-news.js');
const OUT = path.join(ROOT, 'site/data/pubcom-news-index.json');
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.split('\t')).slice(1).filter((r) => r[0] && (r[7] || '').trim());
const yobo = Object.fromEntries(fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]));
const fam = (h) => h.split('.').slice(-3).join('.');
async function get(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'User-Agent': 'chinjo-action (weekly public comment check; https://chinjo-action.vercel.app)', 'Accept-Language': 'ja' } });
    if (r.status !== 200) return { err: 'HTTP ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer()); if (!buf.length) return { err: '空の応答' };
    const cs = ((r.headers.get('content-type') || '').match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let t; try { t = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { t = buf.toString('utf8'); }
    return { url: r.url, text: t };
  } catch (e) { return { err: String(e.name || e) }; }
}
(async () => {
  let out = {}; try { out = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const bad = {}; let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < rows.length) {
    const r = rows[i++]; const id = r[0]; const u = r[7].trim(); const y = yobo[id];
    if (!y || !y.top_url) { bad[id] = 'top_url がない'; continue; }
    const g = await get(u); if (g.err) { bad[id] = g.err; continue; }
    let ok = false; try { ok = fam(new URL(g.url).host) === fam(new URL(y.top_url).host); } catch {}
    if (!ok) { bad[id] = '別のサイト'; continue; }
    const n = news.linksOf(g.text, g.url).length; if (n < 10) { bad[id] = `リンクが少ない（${n}）`; continue; }
    out[id] = g.url;
  } }));
  fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b))), null, 0).replace(/",/g, '",\n') + '\n');
  const reasons = {}; for (const v of Object.values(bad)) { const k = v.replace(/\d+/g, 'N'); reasons[k] = (reasons[k] || 0) + 1; }
  console.log('一覧として読める', Object.keys(out).length, '読めない', Object.keys(bad).length, reasons);
})();
