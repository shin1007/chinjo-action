#!/usr/bin/env node
// パブリックコメント（意見募集）に「誰が意見を出せるか」（住民以外・市外の人も出せるか）を、公式サイトの原文から拾う。
// 問い合わせはしない（自治体・議会には連絡しない）。公開されているページの文だけを読む。
//   node scripts/intake/intake-pubcom-eligibility.js [--limit 120] [--only 東京都/@]   # 結果は scripts/.intake-cache/pubcom-eligibility.json（公開しない）
// 拾った文は「候補」。人が原文を開いて確かめてから、docs/自治体と議会/意見募集/パブリックコメントを出せる人の調査.md に書く。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'scripts/.intake-cache/pubcom-eligibility.json');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const limit = +arg('--limit', 120), only = arg('--only', '');
const strip = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function get(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    if (r.status >= 400) return { err: 'HTTP ' + r.status };
    const ct = r.headers.get('content-type') || ''; if (/pdf|octet/.test(ct)) return { err: 'non-html' };
    const buf = Buffer.from(await r.arrayBuffer());
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html; try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    const links = [...html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, h, tx]) => { try { return { href: new URL(h, r.url).href, text: strip(tx).slice(0, 60) }; } catch { return null; } }).filter(Boolean);
    return { url: r.url, text: strip(html), links };
  } catch (e) { return { err: String(e.name || e) }; } finally { clearTimeout(t); }
}
// 「誰が」意見を出せるかを述べる文（住所・在勤・在学・だれでも・何人も）
const WHO = /(市|町|村|県|府|都|道|区)(内|外)?(に|の)?(住所|在住|在勤|在学|住民)|在勤|在学|どなたでも|何人も|誰でも|だれでも|利害関係|区域外|市外|県外/;
const ASK = /意見(等)?を(提出|述べる|出す)(する)?ことが(できる|でき)|意見(等)?を提出できる|提出できる(者|方|人)|意見を提出(する)?(者|方)|対象(者)?[:：は]|提出資格|どなたでも/;
const GUIDE = /制度|要綱|要領|条例|手続|ご利用|参加するには|意見の出し方|提出方法|よくある/;
function pick(text) {
  const out = [];
  for (const s of text.split(/(?<=[。．])|\s{2,}/)) {
    if (s.length < 12 || s.length > 220) continue;
    if (ASK.test(s) && WHO.test(s)) out.push(s.trim());
  }
  return [...new Set(out)].slice(0, 4);
}
(async () => {
  const pc = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/.intake-cache/pc.json'), 'utf8'));
  let targets = pc.sort((a, b) => (b.pop || 0) - (a.pop || 0));
  if (only) targets = targets.filter((t) => t.id === only); else targets = targets.slice(0, limit);
  let done = {}; try { done = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const q = targets.filter((t) => !done[t.id]);
  async function work(t) {
    const res = { url: t.url, hits: [] };
    const seen = new Set([t.url]);
    const p = await get(t.url);
    if (p.err) { res.err = p.err; done[t.id] = res; return; }
    const consider = async (pg) => { for (const s of pick(pg.text)) res.hits.push({ url: pg.url, s }); };
    await consider(p);
    // 一覧ページの案内リンク（制度・要綱・条例・手続）を2段まで
    let layer = p.links.filter((l) => GUIDE.test(l.text) && /^https?:/.test(l.href) && new URL(l.href).host === new URL(p.url).host && !/\.(pdf|docx?|xlsx?)$/i.test(l.href)).slice(0, 6);
    for (let d = 0; d < 2 && !res.hits.length; d++) {
      const nxt = [];
      for (const l of layer) { if (seen.has(l.href)) continue; seen.add(l.href); const g = await get(l.href); if (g.err) continue; await consider(g); nxt.push(...g.links.filter((x) => GUIDE.test(x.text) && new URL(x.href).host === new URL(g.url).host && !/\.(pdf|docx?|xlsx?)$/i.test(x.href)).slice(0, 3)); if (res.hits.length) break; }
      layer = nxt;
    }
    // 制度の案内に書かれていなければ、一覧にある個々の募集案件のページ（募集要領）を5件まで読む
    if (!res.hits.length) {
      const cases = p.links.filter((l) => l.text.length >= 8 && !GUIDE.test(l.text) && !/結果|過去|一覧|トップ|ホーム/.test(l.text) && new URL(l.href).host === new URL(p.url).host && !seen.has(l.href) && !/\.(pdf|docx?|xlsx?)$/i.test(l.href)).slice(0, 5);
      for (const l of cases) { const g = await get(l.href); if (g.err) continue; await consider(g); if (res.hits.length) { res.via = 'case'; break; } }
    }
    done[t.id] = res;
  }
  let i = 0; const N = 6;
  await Promise.all(Array.from({ length: N }, async () => { while (i < q.length) { const t = q[i++]; await work(t); if (i % 10 === 0) { fs.writeFileSync(OUT, JSON.stringify(done, null, 1)); console.error(i + '/' + q.length); } } }));
  fs.writeFileSync(OUT, JSON.stringify(done, null, 1));
  const v = Object.values(done); console.log('調べた', v.length, '文が拾えた', v.filter((x) => x.hits && x.hits.length).length, '開けなかった', v.filter((x) => x.err).length);
})();
