// サイトの HTML にある外部リンクが開けるかを確かめる（相手先に負荷をかけない：HEAD を先に、同じ相手先には1件ずつ・間をあけ、全体も同時に8件まで。本文は読まない）。
//   node scripts/tools/check-external-links.js            … すべて確かめる
//   node scripts/tools/check-external-links.js --theme-refs … themes/*/asks-*.js の refs の URL も含める
// 結果：scripts/.link-check-external.json（Git には入れない）。404・410・接続できない＝「切れ」、403・429・5xx など＝「要確認」。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const GAP_MS = 1500; // 同じ相手先への間隔
const TOTAL = 8; // 全体の同時接続
const OWN = new Set(['chinjo-action.vercel.app']);

const urls = new Map(); // url -> 使っている場所
const add = (u, where) => { try { const h = new URL(u).host; if (OWN.has(h)) return; } catch { return; } if (!urls.has(u)) urls.set(u, new Set()); urls.get(u).add(where); };
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['data', 'vendor', 'fonts', 'img', 'js', 'css'].includes(e.name)) walk(p); continue; }
    if (!p.endsWith('.html')) continue;
    const rel = path.relative(SITE, p);
    for (const m of fs.readFileSync(p, 'utf8').matchAll(/href="(https?:\/\/[^"#]+)/g)) add(m[1].replace(/&amp;/g, '&'), rel);
  }
};
walk(SITE);
if (process.argv.includes('--theme-refs')) {
  for (const theme of fs.readdirSync(path.join(SITE, 'themes'))) {
    const window = {};
    for (const f of ['asks-national.js', 'asks-local.js']) {
      const p = path.join(SITE, 'themes', theme, f);
      if (fs.existsSync(p)) new Function('window', fs.readFileSync(p, 'utf8'))(window);
    }
    for (const a of window.ASKS || []) for (const r of a.refs || []) add(r.url, `themes/${theme}/${a.id}`);
  }
}

const headers = { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: 'text/html,*/*;q=0.5' };
async function once(url, method) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const res = await fetch(url, { method, redirect: 'follow', signal: ac.signal, headers });
    ac.abort(); // 本文は読まない
    return { status: res.status, final: res.url };
  } catch (e) {
    return { status: `ERR ${e.cause?.code || e.name}` };
  } finally { clearTimeout(timer); }
}
async function check(url) {
  let r = await once(url, 'HEAD');
  if (typeof r.status === 'number' && r.status < 400) return r;
  const g = await once(url, 'GET'); // HEAD を受け付けない相手のため、だめだったものだけ GET で確かめ直す
  return g;
}

(async () => {
  const byHost = new Map();
  for (const u of urls.keys()) { const h = new URL(u).host; if (!byHost.has(h)) byHost.set(h, []); byHost.get(h).push(u); }
  const results = {};
  const hosts = [...byHost.keys()];
  let done = 0;
  const total = urls.size;
  const worker = async () => {
    while (hosts.length) {
      const h = hosts.shift();
      for (const u of byHost.get(h)) {
        results[u] = await check(u);
        done++;
        if (done % 25 === 0) process.stdout.write(`\r${done}/${total}`);
        await new Promise((r) => setTimeout(r, GAP_MS));
      }
    }
  };
  await Promise.all(Array.from({ length: TOTAL }, worker));
  const out = Object.entries(results).map(([url, r]) => ({ url, ...r, where: [...urls.get(url)] }));
  fs.writeFileSync(path.join(__dirname, '..', '.link-check-external.json'), JSON.stringify(out, null, 1));
  const cls = (r) => (typeof r.status === 'number' ? (r.status < 400 ? 'ok' : [404, 410].includes(r.status) ? 'broken' : 'check') : (/ENOTFOUND/.test(r.status) ? 'broken' : 'check'));
  const n = { ok: 0, broken: 0, check: 0 };
  for (const r of out) n[cls(r)]++;
  console.log(`\n${total}件：開ける ${n.ok}・切れ ${n.broken}・要確認 ${n.check} → scripts/.link-check-external.json`);
})();
