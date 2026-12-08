#!/usr/bin/env node
// 意見募集ページ（yobo.jsonl の pubcom_url）に、RSS/Atom があるかを調べる（自治体には連絡しない）。
//   node scripts/intake/intake-pubcom-feeds.js [--limit N]   # 結果は scripts/.intake-cache/pubcom-feeds.json（公開しない）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'scripts/.intake-cache/pubcom-feeds.json');
const li = process.argv.indexOf('--limit'); const limit = li > 0 ? +process.argv[li + 1] : 99999;
const rows = fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter((r) => r.pubcom_url).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(0, limit);
let done = {}; try { done = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
async function get(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)' } });
    if (r.status >= 400) return { err: 'HTTP ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer()); const ct = r.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html; try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    return { url: r.url, html };
  } catch (e) { return { err: String(e.name || e) }; } finally { clearTimeout(t); }
}
(async () => {
  const q = rows.filter((r) => !done[r.id]); let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < q.length) { const r = q[i++]; const p = await get(r.pubcom_url); const o = { url: r.pubcom_url };
    if (p.err) o.err = p.err; else {
      const feeds = [...p.html.matchAll(/<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]*>/gi)].map((m) => (m[0].match(/href=["']([^"']+)/i) || [])[1]).filter(Boolean).map((h) => { try { return new URL(h, p.url).href; } catch { return null; } }).filter(Boolean);
      const links = [...p.html.matchAll(/<a\s[^>]*href=["']([^"']*(?:rss|feed|\.xml)[^"']*)["'][^>]*>/gi)].map((m) => { try { return new URL(m[1], p.url).href; } catch { return null; } }).filter(Boolean);
      o.feeds = [...new Set(feeds)]; o.rsslinks = [...new Set(links)].slice(0, 3);
    }
    done[r.id] = o; if (i % 50 === 0) { fs.writeFileSync(OUT, JSON.stringify(done)); console.error(i + '/' + q.length); } } }));
  fs.writeFileSync(OUT, JSON.stringify(done));
  const v = Object.values(done); console.log('調べた', v.length, 'link rel で feed あり', v.filter((x) => x.feeds && x.feeds.length).length, 'RSSらしいリンクあり', v.filter((x) => x.rsslinks && x.rsslinks.length).length, '開けず', v.filter((x) => x.err).length);
})();
