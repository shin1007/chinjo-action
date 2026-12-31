#!/usr/bin/env node
// 公式の議員名簿が見つからない議会（site/data/roster.json で url が null のもの）について、
// 「公式ではない」名簿のページ（議員個人のサイト・政党の支部・選挙情報サイト・議会だよりの PDF・Wikipedia など）を探す。
//   node scripts/roster/roster-unofficial.js --next 20     … まだ探していない議会を20件
//   node scripts/roster/roster-unofficial.js --only 北海道/磯谷郡蘭越町  … 1件だけやり直す
// 探し方：Yahoo! JAPAN の検索結果から「地方議員マップ（chihogiin.jp）」「地方議会ドットコム（chihougikai.com）」のページを開き、
//   その議会の名前（市町村名・都道府県名）が合っていて、議員の氏名が5人以上読み取れたものだけを採る。検索の抜粋だけで採ることはしない。
//   個人サイト・新聞・政党・選挙情報サイトは、別の自治体の名簿を拾う誤りが多かったので採らない（2026-12-31）。
// 結果：site/data/roster-unofficial.json（{ "<id>": {url, title, kind, count, sample, checked_at} }）。公式の roster.json には入れない。
//   公式サイトらしいドメインの当たり（公式の名簿の見落とし）は、探した記録の official_hit に残す（人が確かめて roster.json へ）。
// 探した記録：scripts/roster/roster-unofficial-log.json（探して見つからなかったものも残す）
'use strict';
const fs = require('fs');
const path = require('path');
const { read, html } = require('./roster-names.js');

const DATA = path.join(__dirname, '..', '..', 'site', 'data');
const OUT = path.join(DATA, 'roster-unofficial.json');
const LOG = path.join(__dirname, 'roster-unofficial-log.json');
const today = () => new Date().toISOString().slice(0, 10);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36';

const BLOCK = /go2senkyo|seijiyama|google\.|youtube|facebook|twitter|x\.com|instagram|amazon|rakuten|minkabu|yahoo\.co\.jp\/search|baidu|weblio|goo\.ne\.jp\/search/;
const OFFICIAL = /(^|\.)lg\.jp$|^www\.(city|town|vill|pref)\.|^(city|town|vill|pref)\./;
const KIND = [
  [/wikipedia/, 'Wikipedia'],
  [/jcp|komei|ldp|cdp|dpfp|kokumin|sanseito|ishin|reiwa|jimin|公明|共産/, '政党・支部のサイト'],
  [/senkyo|election|chihougikai|chihogiin|giins\.jp|vote/, '選挙情報・議員情報の民間サイト'],
  [/\.pdf(\?|$)/, '議会だより・資料（PDF）'],
];
const kindOf = (u, title) => {
  for (const [re, k] of KIND) if (re.test(u) || re.test(title)) return k;
  return /議会だより|議会広報|議会報/.test(title) ? '議会だより・広報' : 'そのほか（議員個人・民間のサイトなど）';
};

async function search(q) {
  const r = await fetch(`https://search.yahoo.co.jp/search?p=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
  const t = await r.text();
  const out = [...t.matchAll(/href="(https?:\/\/[^"#]+)/g)].map((m) => m[1].replace(/&amp;/g, '&')).filter((u) => !/yahoo\.co\.jp|yimg|yjtag| west\.|wikimedia/.test(u));
  return [...new Set(out)];
}


// 地方議員マップ（chihogiin.jp。各議会の公開情報をもとにした民間の非公式サイト）：議員一覧のページから名前を読む
async function chihogiin(pref, town, stem, urls) {
  const slugs = [...new Set(urls.map((u) => (u.match(/^https:\/\/chihogiin\.jp\/(?:giin\/)?([a-z0-9]+(?:-[a-z0-9]+)*?)(?:-\d\d)?(?:[/?#]|$)/) || [])[1]).filter(Boolean))].slice(0, 4);
  for (const slug of slugs) {
    const p = await html(`https://chihogiin.jp/${slug}`);
    if (p.error || !p.html) continue;
    const title = ((p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
    const text = p.html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');
    if (!new RegExp(`^${town.replace(/^.+?郡/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}の`).test(title) || !text.includes(pref)) continue;
    const names = [...p.html.matchAll(/<a[^>]+href="\/giin\/[^"]+"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]+>/g, '|').split('|').map((x) => x.trim()).filter(Boolean)[0]).filter((x) => x && /^[\p{Script=Han}ぁ-んァ-ヶー々 　]{2,12}$/u.test(x));
    const uniq = [...new Set(names)];
    if (uniq.length >= 5 && uniq.length <= 110) return { url: `https://chihogiin.jp/${slug}`, title, kind: '地方議員マップ（民間の非公式サイト）', count: uniq.length, names: uniq, sample: uniq.slice(0, 3), checked_at: today() };
  }
  return null;
}

async function probe(id) {
  const [pref, muni] = id.split('/');
  const town = muni.replace(/^.+?郡/, '');
  const stem = town.replace(/[市町村区]$/, '');
  const cname = `${pref}${town}議会`;
  const urls = [];
  for (const q of [`${pref}${town}議会 議員一覧`, `${pref}${town} 議員名簿 議員紹介`, `地方議員マップ ${town} 議員一覧`]) {
    try { urls.push(...(await search(q))); } catch { /* 次へ */ }
  }
  const tried = [];
  const cg = await chihogiin(pref, town, stem, urls).catch(() => null);
  if (cg) return { hit: cg, official: [], tried: [cg.url] };
  const official = [];
  for (const u of [...new Set(urls)]) {
    let host; try { host = new URL(u).hostname; } catch { continue; }
    if (BLOCK.test(host + u)) continue;
    if (OFFICIAL.test(host)) {
      if (official.length < 4 && !/gijiroku|kaigiroku|dbsr|\.(pdf)$/i.test(u)) {
        const b = await read(u, 5, 110);
        if (!b.error && b.names && b.names.length >= 5) official.push(`${b.url || u} ${b.names.length}人 ${b.names.slice(0, 2).join('・')}`);
      }
      continue;
    }
    // 2026-12-31：個人サイト・新聞・選挙情報・政党のサイトは、別の自治体の名簿を拾う誤りが多かったので採らない。採るのは地方議会ドットコムだけ
    if (!/(^|\.)chihougikai\.com$/.test(host)) continue;
    if (tried.length >= 6) break;
    tried.push(u);
    const p = await html(u);
    if (p.error) continue;
    const text = (p.html || p.text || '');
    const flat = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');
    if (!flat.includes(stem) || !/議員/.test(flat)) continue;
    const b = await read(u, 5, 110);
    if (b.error || !b.names || b.names.length < 5) continue;
    const title = ((text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    // 町名が名簿の近く（見出し・タイトル・本文の頭）に出ていること（別の自治体の一覧に1語だけ出るものを除く）
    if (!(title.includes(stem) || flat.slice(0, 3000).includes(stem))) continue;
    return { hit: { url: b.url || u, title, kind: kindOf(u, title), count: b.names.length, names: b.names, sample: b.names.slice(0, 3), checked_at: today() }, official, tried };
  }
  return { hit: null, official, tried, cname };
}

(async () => {
  const args = process.argv.slice(2);
  const opt = (k) => args.flatMap((a, i) => (args[i - 1] === k ? [a] : []));
  const roster = JSON.parse(fs.readFileSync(path.join(DATA, 'roster.json'), 'utf8'));
  const res = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {};
  const only = opt('--only');
  let todo = Object.keys(roster).filter((id) => !roster[id].url);
  todo = only.length ? todo.filter((id) => only.includes(id)) : todo.filter((id) => !(id in log)).slice(0, Number(opt('--next')[0] || 20));
  const queue = [...todo];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let id; (id = queue.shift());) {
      const r = await probe(id);
      log[id] = { searched_at: today(), found: !!r.hit, official_hit: r.official.slice(0, 3), tried: r.tried };
      if (r.hit) res[id] = r.hit;
      console.error(`${r.hit ? '○' : '×'} ${id} ${r.hit ? `${r.hit.kind} ${r.hit.count}人 ${r.hit.url}` : `（公式らしい当たり ${r.official.length} 件）`}`);
    }
  }));
  const sort = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'ja')));
  fs.writeFileSync(OUT, JSON.stringify(sort(res), null, 1) + '\n');
  fs.writeFileSync(LOG, JSON.stringify(sort(log), null, 1) + '\n');
})();
