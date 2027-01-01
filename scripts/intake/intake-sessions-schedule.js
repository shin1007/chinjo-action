#!/usr/bin/env node
// 定例会の月がまだ分かっていない議会について、議会の公式サイトの日程・議会だより・会議録のページをたどり、
// 「ある年の定例会の日程」の月を読み取る（条例に書いてある月ではなく、ある1年の日程から）。
//   node scripts/intake/intake-sessions-schedule.js --next 30 --workers 8          … 探して一覧を出す（書かない）
//   node scripts/intake/intake-sessions-schedule.js --next 30 --workers 8 --apply  … 読み取れたものを chinjo.jsonl の sessions と sources に書く
// 読み取りの決まり（推測では入れない）：
//   ・その議会の公式ドメイン（sites.js と、すでに集めた出典の URL）のページ・PDF だけ。議会の名前がページに書いてあること。
//   ・1つのページの中で、同じ年（令和◯年・◯年）の「第1回定例会」から「第N回定例会」までが、すべて月つきで並んでいること（年◯回と書いてあればその数、なければ4）。
//     または「◯月定例会」が同じ年で、ちょうどその数の別々の月になっていること。臨時会は数えない。
// 探した記録：~/workspace/chinjo-action-work/sessions-0101/schedule-log.json（見つからなかったものも残す）
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { html } = require('../roster/roster-names.js');

const FILE = path.join(__dirname, '..', '..', 'site', 'data', 'intake', 'chinjo.jsonl');
const argv0 = process.argv.slice(2);
const LOGNAME = argv0.includes('--log') ? argv0[argv0.indexOf('--log') + 1] : 'schedule-log.json';
const LOG = path.join(process.env.HOME, 'workspace', 'chinjo-action-work', 'sessions-0101', LOGNAME);
const today = () => new Date().toISOString().slice(0, 10);
const SITES = (() => { const ctx = { window: {} }; try { vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'data', 'sites.js'), 'utf8'), ctx); } catch { /* なし */ } return ctx.window.SITES || {}; })();
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const KAN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const half = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

const startUrls = (r) => {
  const us = [r.page_url, r.top_url, ...(r.sources || []).map((s) => s.url)];
  for (const u of [].concat((SITES[r.pref] || {})[r.id.split('/')[1]] || [])) if (typeof u === 'string') us.push(u);
  return [...new Set(us.filter((u) => /^https?:/.test(u || '')))];
};
const textOf = (p) => (p.html || p.text || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ');
const linksOf = (p, base) => {
  const out = [];
  for (const m of (p.html || '').matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base).href; } catch { continue; }
    if (/^https?:/.test(u)) out.push({ u, t });
  }
  return out;
};
const WANT = /日程|会期|定例会|開催|会議録|議会だより|議会報|議会広報|議会のしくみ|議会の概要|本会議|会議結果|議案|一般質問|年間|カレンダー|傍聴|インターネット中継|録画/;
const AVOID = /\.(jpg|png|gif|zip|docx?|xlsx?)$|facebook|twitter|youtube|instagram|mailto:/i;

// 1ページの文字から、月を決められる年を探す
function scan(text, town) {
  const t = half(text).replace(/[ 　\t]+/g, '');
  if (!t.includes(town)) return null;
  const eraYear = (s) => { const m = s.match(/(令和|平成)(元|\d{1,2})年/); if (m) return (m[1] === '令和' ? 2018 : 1988) + (m[2] === '元' ? 1 : Number(m[2])); const g = s.match(/(20\d\d)年/); return g ? Number(g[1]) : 0; };
  const byYear = {};
  const push = (y, n, mo, q) => { if (!y || mo < 1 || mo > 12) return; ((byYear[y] ||= { nth: {}, mon: {} })[n ? 'nth' : 'mon'][n || mo] = { mo, q }); };
  // 例：令和7年第1回定例会（3月4日〜） ／ 第1回定例会3月 ／ 令和7年第1回（3月）定例会
  for (const m of t.matchAll(/((?:令和|平成)(?:元|\d{1,2})年|20\d\d年)?[^\n]{0,6}?第(\d{1,2})回(?:市議会|町議会|村議会|区議会|議会)?定例会[^\n]{0,6}?(\d{1,2})月/g)) {
    push(eraYear(m[1] || ''), Number(m[2]), Number(m[3]), m[0]);
  }
  for (const m of t.matchAll(/((?:令和|平成)(?:元|\d{1,2})年|20\d\d年)(\d{1,2})月(?:招集)?(?:市議会|町議会|村議会|区議会|議会)?定例会/g)) {
    push(eraYear(m[1]), 0, Number(m[2]), m[0]);
  }
  const times = (t.match(/定例会[^。\n]{0,12}年(\d|[一二三四五六])回/) || t.match(/年(\d|[一二三四五六])回[^。\n]{0,8}定例会/) || [])[1];
  const want = times ? (KAN[times] || Number(times)) : 4;
  for (const y of Object.keys(byYear).sort((a, b) => b - a)) {
    const { nth, mon } = byYear[y];
    if (Object.keys(nth).length === want && Array.from({ length: want }, (_, i) => i + 1).every((i) => nth[i])) {
      const ms = Object.values(nth).map((x) => x.mo);
      if (new Set(ms).size === want && ms.every((m, i) => i === 0 || m > ms[i - 1])) return { months: ms.join('・'), quote: Object.values(nth).map((x) => x.q).join(' / ').slice(0, 200), year: y };
    }
    const ms = [...new Set(Object.values(mon).map((x) => x.mo))].sort((a, b) => a - b);
    if (Object.keys(mon).length === want && ms.length === want) return { months: ms.join('・'), quote: Object.values(mon).map((x) => x.q).join(' / ').slice(0, 200), year: y };
  }
  return null;
}

async function probe(r) {
  const town = r.name.replace(/^.+?郡/, '').replace(/[市町村区]$/, '');
  const hosts = new Set(startUrls(r).map(hostOf));
  const seen = new Set();
  const tried = [];
  let queue = startUrls(r).map((u) => ({ u, d: 0 }));
  let pdfs = 0;
  while (queue.length && tried.length < 30) {
    const { u, d } = queue.shift();
    if (seen.has(u)) continue;
    seen.add(u);
    const isPdf = /\.pdf($|\?)/i.test(u);
    if (isPdf && pdfs >= 8) continue;
    if (isPdf) pdfs++;
    tried.push(u);
    const p = await html(u);
    if (p.error) continue;
    const hit = scan(textOf(p), town);
    if (hit) return { ...hit, url: u, tried };
    if (d >= 3 || isPdf) continue;
    const next = linksOf(p, u).filter((l) => hosts.has(hostOf(l.u)) && !AVOID.test(l.u) && (WANT.test(l.t) || /nittei|kaiki|teirei|gikai.*dayori|kaigiroku/i.test(l.u)) && !seen.has(l.u));
    // 日程・定例会の語が入ったリンクを先に
    next.sort((a, b) => (/日程|会期|定例会/.test(b.t) ? 1 : 0) - (/日程|会期|定例会/.test(a.t) ? 1 : 0));
    queue.push(...next.slice(0, 12).map((l) => ({ u: l.u, d: d + 1 })));
  }
  return { tried };
}

(async () => {
  const args = process.argv.slice(2);
  const opt = (k) => args.flatMap((a, i) => (args[i - 1] === k ? [a] : []));
  const apply = args.includes('--apply');
  const lines = fs.readFileSync(FILE, 'utf8').split('\n');
  const rows = lines.map((l) => (l.trim() ? JSON.parse(l) : null));
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {};
  const only = opt('--only');
  const todo = rows.filter((r) => r && !r.sessions && (only.length ? only.includes(r.id) : !(r.id in log)))
    .sort((a, b) => (args.includes('--pop') ? (b.population || 0) - (a.population || 0) : 0))
    .slice(0, Number(opt('--next')[0] || 30));
  const queue = [...todo];
  const found = {};
  await Promise.all(Array.from({ length: Number(opt('--workers')[0] || 4) }, async () => {
    for (let r; (r = queue.shift());) {
      let x; try { x = await probe(r); } catch (e) { x = { tried: [], err: String(e) }; }
      log[r.id] = { at: today(), months: x.months || null, url: x.url || null, tried: x.tried };
      if (x.months) { found[r.id] = x; console.error(`○ ${r.id}\t${x.months}\t${x.year}\t${x.url}\t${x.quote.slice(0, 90)}`); } else console.error(`× ${r.id}`);
    }
  }));
  fs.writeFileSync(LOG, JSON.stringify(log, null, 1));
  if (apply) {
    const out = lines.map((l, i) => {
      const r = rows[i];
      if (!r || !found[r.id]) return l;
      const f = found[r.id];
      r.sources.push({ fields: ['sessions'], quote: `${f.year}年の定例会の日程：${f.quote}`, url: f.url, checked_at: today(), route: 'official_site', confidence: 'likely', from: 'intake-schedule' });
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
