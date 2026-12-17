#!/usr/bin/env node
// pubcom-eligibility-check.js で確かめられなかった自治体について、自治体の公式サイトの中を意見募集のページから順にたどり、
// 「意見を出せる人」を述べる文を探す。自治体には問い合わせない。公開されているページを読むだけ（1自治体あたり最大 30 ページ）。
//   node scripts/intake/pubcom-eligibility-crawl.js <check.json> --out <crawl.json> [--only 鳥取県/日野郡日南町]
// 出発点：Muse が挙げた URL（開ければ）、台帳 site/data/intake/yobo.jsonl の pubcom_url、公式サイトのトップ。
'use strict';
const fs = require('fs'), path = require('path');
const E = require('./pubcom-eligibility-check.js');
const ROOT = path.join(__dirname, '..', '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
const inp = process.argv[2], OUT = arg('--out'), only = arg('--only');
if (!inp || !OUT) { console.error('使い方: node scripts/intake/pubcom-eligibility-crawl.js <check.json> --out <crawl.json>'); process.exit(1); }
const check = JSON.parse(fs.readFileSync(inp, 'utf8'));
const yobo = {};
for (const l of fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').split('\n')) { if (!l) continue; try { const j = JSON.parse(l); if (j.pubcom_url) yobo[j.id] = j.pubcom_url; } catch {} }
const TOPIC = /パブリック|パブコメ|意見公募|意見募集|意見提出|ご意見|市民意見|町民意見|村民意見/;
const GUIDE = /要綱|要領|条例|制度|手続|実施|ガイド|よくある|について/;
const SKIP = /\.(pdf|docx?|xlsx?|zip|jpe?g|png)(\?|$)/i;
const root = (h) => h.split('.').slice(-3).join('.'); // 同じ自治体のサイトの中だけたどる（www.city.xx.lg.jp と city.xx.lg.jp など）
const STOP = /提出方法|提出先|応募方法|意見の提出|募集期間|問い合わせ|閲覧|様式|資料|※|お寄せください|ご覧/;
const ANY = new RegExp([E.ASK.source, ...Object.values(E.CATS).map((r) => r.source)].join('|'));
const cut = (w) => { const o = Math.max(0, w.search(ANY)) + 12; const m = w.slice(o).search(STOP); let t = (m >= 0 ? w.slice(0, o + m) : w).trim(); if (t.length > 220) t = t.slice(0, 220).replace(/[^。）)」]*$/, '') || t.slice(0, 220); return t; };
const SCORE = ['住所', '勤務', '在学', '事業所', '利害', '納税'];
function evaluate(pg) {
  let best = null, n = 0;
  for (const w of E.windows(pg.text)) { const q = cut(w); const c = E.cats(q); const k = c.filter((x) => SCORE.includes(x)).length + (c.includes('誰でも') ? 2 : 0); if (k > n || (k === n && best && q.length < best.length && q.length > 30)) { best = q; n = k; } }
  return n >= 2 ? { quote: best, n } : null;
}
async function one(id, c) {
  const host = (() => { try { return new URL(c.url).host; } catch { return ''; } })();
  const seeds = [c.url, yobo[id], host && `https://${host}/`].filter(Boolean);
  const seen = new Set(), queue = seeds.map((u) => ({ u, d: 0 })); let found = null, pages = 0; const tried = [];
  while (queue.length && pages < 30 && !found) {
    const { u, d } = queue.shift(); if (seen.has(u) || SKIP.test(u)) continue; seen.add(u);
    const pg = await E.get(u); pages++; if (pg.err) { tried.push(`${u}（${pg.err}）`); continue; }
    const ev = TOPIC.test(pg.text) ? evaluate(pg) : null;
    if (ev) { found = { url: pg.url, ...ev }; break; }
    if (d >= 3) continue;
    const next = pg.links.filter((l) => { try { return root(new URL(l.href).host) === root(new URL(pg.url).host) && !seen.has(l.href) && !SKIP.test(l.href); } catch { return false; } })
      .map((l) => ({ l, s: (TOPIC.test(l.text) ? 3 : 0) + (GUIDE.test(l.text) && TOPIC.test(pg.text.slice(0, 400)) ? 1 : 0) + (/oshirase|kurashi|pubcom|public|iken|comment/i.test(l.href) ? 1 : 0) }))
      .filter((x) => x.s >= 3).sort((a, b) => b.s - a.s).slice(0, 5);
    for (const x of next) queue.push({ u: x.l.href, d: d + 1 });
  }
  return { ...(found ? { status: 'ok', ...found } : { status: 'fail', tried: tried.slice(0, 4) }), pages, muse: c.url };
}
(async () => {
  const ids = Object.keys(check).filter((id) => check[id].status !== 'ok' && (!only || id === only));
  let done = {}; try { done = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const q = ids.filter((id) => !done[id]); let i = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < q.length) { const id = q[i++]; done[id] = await one(id, check[id]); fs.writeFileSync(OUT, JSON.stringify(done, null, 1)); } }));
  const c = {}; for (const v of Object.values(done)) c[v.status] = (c[v.status] || 0) + 1; console.log(c);
})();
