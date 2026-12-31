#!/usr/bin/env node
// 定例会が開かれる月がまだ分かっていない議会（site/data/intake/chinjo.jsonl の sessions がないもの）について、
// 案内ページではなく、条例・規則（例規集）や議会の日程のページを探して、定例会の月を読み取る。
//   node scripts/intake/intake-sessions-reiki.js --next 30          … まだ探していない議会を30件（結果は書かず一覧を出す）
//   node scripts/intake/intake-sessions-reiki.js --next 30 --apply  … 読み取れたものを chinjo.jsonl の sessions と sources に書く
// 読み取りの決まりは intake-sessions.js の monthsOf と同じ（「定例」の語が近くにある4つの月の並びだけ。年◯回と書いてあればその数）。
// 採るのは、公式サイト・例規集のページ（自治体のドメイン、または例規集のサービス）で、その自治体の名前が書いてあるものだけ。推測では入れない。
// 探した記録：~/workspace/chinjo-action-work/ に出す（探して見つからなかったものも残す）。
'use strict';
const fs = require('fs');
const path = require('path');
const { monthsOf } = require('./intake-sessions.js');
const { html } = require('../roster/roster-names.js');

const FILE = path.join(__dirname, '..', '..', 'site', 'data', 'intake', 'chinjo.jsonl');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36';
const today = () => new Date().toISOString().slice(0, 10);
const OFFICIAL = /(^|\.)lg\.jp$|^(www\.)?(city|town|vill|pref)\.|(^|\.)(d1-law\.com|legal-square\.com|g-reiki\.net|reiki-sys\.com|houreikt\.jp)$|reiki|jourei|gikai\.[a-z.]+$/;
// その議会の公式サイトのドメイン（sites.js と、すでに集めた出典の URL）。隣の町の資料や、県・市の資料を拾わないために、ここにあるドメインのページだけを使う
const vm = require('vm');
const SITES = (() => { const ctx = { window: {} }; try { vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'data', 'sites.js'), 'utf8'), ctx); } catch { /* なし */ } return ctx.window.SITES || ctx.SITES || {}; })();
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const allowedHosts = (r) => {
  const hs = new Set([r.top_url, r.page_url, ...(r.sources || []).map((s) => s.url)].filter(Boolean).map(hostOf));
  const m = (SITES[r.pref] || {})[r.id.split('/')[1]] || [];
  for (const u of [].concat(m)) if (typeof u === 'string' && /^https?:/.test(u)) hs.add(hostOf(u));
  return hs;
};
const BLOCK = /go2senkyo|google\.|youtube|facebook|twitter|x\.com|wikipedia|yahoo|chiebukuro|note\.com/;

async function search(q) {
  const r = await fetch(`https://search.yahoo.co.jp/search?p=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
  const t = await r.text();
  return [...new Set([...t.matchAll(/href="(https?:\/\/[^"#]+)/g)].map((m) => m[1].replace(/&amp;/g, '&')).filter((u) => !/yahoo\.co\.jp|yimg|yjtag/.test(u)))];
}

async function probe(r) {
  const town = r.name.replace(/^.+?郡/, '');
  const queries = [`${r.pref}${town} 議会の定例会の回数を定める条例`, `${r.pref}${town}議会 定例会 年4回 招集 月`];
  const urls = [];
  for (const q of queries) { try { urls.push(...(await search(q))); } catch { /* 次へ */ } }
  const tried = [];
  const ok = allowedHosts(r);
  for (const u of [...new Set(urls)]) {
    let host; try { host = new URL(u).hostname; } catch { continue; }
    if (BLOCK.test(host) || !OFFICIAL.test(host) || !ok.has(hostOf(u))) continue;
    if (tried.length >= 6) break;
    tried.push(u);
    const p = await html(u);
    if (p.error) continue;
    const text = (p.html || p.text || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ');
    if (!text.includes(town)) continue;
    for (const sent of text.split(/[。\n]/)) {
      const s = sent.trim();
      if (!/定例会/.test(s) || s.length > 160 || /又は|または|もしくは|通年/.test(s)) continue;
      const months = monthsOf(s);
      if (months) return { months, quote: s, url: u, tried };
    }
  }
  return { tried };
}

(async () => {
  const args = process.argv.slice(2);
  const opt = (k) => args.flatMap((a, i) => (args[i - 1] === k ? [a] : []));
  const apply = args.includes('--apply');
  const lines = fs.readFileSync(FILE, 'utf8').split('\n');
  const rows = lines.map((l) => (l.trim() ? JSON.parse(l) : null));
  const logFile = path.join(process.env.HOME, 'workspace', 'chinjo-action-work', 'roster-1231', 'sessions-reiki-log.json');
  const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
  const only = opt('--only');
  let todo = rows.filter((r) => r && !r.sessions && (only.length ? only.includes(r.id) : !(r.id in log)));
  todo = todo.slice(0, Number(opt('--next')[0] || 30));
  const queue = [...todo];
  const found = {};
  await Promise.all(Array.from({ length: Number(opt("--workers")[0] || 4) }, async () => {
    for (let r; (r = queue.shift());) {
      const x = await probe(r);
      log[r.id] = { at: today(), months: x.months || null, url: x.url || null, tried: x.tried };
      if (x.months) { found[r.id] = x; console.error(`○ ${r.id}\t${x.months}\t${x.url}\t${x.quote.slice(0, 70)}`); } else console.error(`× ${r.id}`);
    }
  }));
  fs.writeFileSync(logFile, JSON.stringify(log, null, 1));
  if (apply) {
    const out = lines.map((l, i) => {
      const r = rows[i];
      if (!r || !found[r.id]) return l;
      const f = found[r.id];
      r.sources.push({ fields: ['sessions'], quote: f.quote, url: f.url, checked_at: today(), route: 'official_site', confidence: 'confirmed', from: 'intake-reiki' });
      const o = {};
      for (const [k, v] of Object.entries(r)) {
        if (k === 'sources' && !('deadline' in r)) o.sessions = f.months;
        o[k] = v;
        if (k === 'deadline') o.sessions = f.months;
      }
      return JSON.stringify(o);
    });
    fs.writeFileSync(FILE, out.join('\n'));
  }
})();
