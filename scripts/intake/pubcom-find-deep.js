#!/usr/bin/env node
// yobo.jsonl で pubcom_url がない自治体の「意見募集・パブリックコメント」の一覧ページを、公式サイトのリンクをたどって探し直す。
//   node scripts/intake/pubcom-find-deep.js [--limit N] [--skip N] [--out FILE]
// 人口の多い順。実際に開いて、題名か見出しに語があり、案件らしいリンクか「実施していない」旨の文があるものだけ候補にする。
// 開くのは HTML のテキストだけ。結果は --out（既定 /tmp/pubcom-deep.json）に書くだけ。取り込みは pubcom-apply-deep.js。
'use strict';
const fs = require('fs');
const path = require('path');
const { page, host } = require('../roster/roster-find-deep.js');

const DATA = path.join(__dirname, '..', '..', 'site', 'data');
const today = () => new Date().toISOString().slice(0, 10);
const PC = /パブリック・?コメント|パブコメ|意見募集|意見公募|意見提出手続|意見を募集/;
const NOT = /結果|終了|実施状況|過去|アーカイブ|意見箱|ご意見・ご要望|市長への|ご意見をお聞かせ|お問い合わせ/;
const HUB = /市政|町政|村政|区政|行政|計画|施策|市民参加|参加|協働|広報|お知らせ|新着|情報公開|政策|まちづくり|募集/;

const head = (t) => t.replace(/&nbsp;/g, ' ').replace(/\s*[|｜\-／/–]\s*[^|｜\-／/–]*$/, '').trim();
const isListing = (p) => p && PC.test(p.title) && !NOT.test(head(p.title));
// 題名が長い＝個々の案件のページ。そこから「パブリックコメント」「意見募集」だけの短いリンクで一覧に上がれるか試す
const isCase = (p) => head(p.title).length > 22;
async function toList(q, seen) {
  if (!isCase(q)) return { url: q.url, title: head(q.title).slice(0, 100), kind: 'list' };
  const h = host(q.url);
  for (const l of q.links.filter((l) => host(l.href) === h && PC.test(l.text) && l.text.length <= 22 && !NOT.test(l.text)).slice(0, 3)) {
    if (seen.has(l.href) || l.href === q.url) continue;
    seen.add(l.href);
    const z = await page(l.href);
    if (z && PC.test(z.title) && !isCase(z)) return { url: z.url, title: head(z.title).slice(0, 100), kind: 'list' };
  }
  return { url: q.url, title: head(q.title).slice(0, 100), kind: 'case' };
}

async function find(starts) {
  const seen = new Set();
  let frontier = starts.filter(Boolean).map((u) => ({ u, d: 0 }));
  let opened = 0;
  while (frontier.length && opened < 45) {
    const nextF = [];
    for (const { u, d } of frontier) {
      if (seen.has(u)) continue;
      seen.add(u);
      const p = await page(u); opened++;
      if (!p) continue;
      if (d > 0 && isListing(p)) return { ...(await toList(p, seen)), opened };
      const h = host(p.url);
      const same = p.links.filter((l) => host(l.href) === h);
      for (const c of same.filter((l) => PC.test(l.text) && !NOT.test(l.text) && l.text.length <= 40).slice(0, 4)) {
        if (seen.has(c.href)) continue;
        seen.add(c.href);
        const q = await page(c.href); opened++;
        if (q && PC.test(q.title)) return { ...(await toList(q, seen)), opened };
        if (q && PC.test(q.text.slice(0, 3000)) && !isCase(q)) return { url: q.url, title: head(q.title).slice(0, 100), kind: 'list', opened };
      }
      if (d < 2) for (const l of same.filter((l) => HUB.test(l.text) && l.text.length <= 20).slice(0, 8)) nextF.push({ u: l.href, d: d + 1 });
    }
    frontier = nextF;
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const limit = Number(arg('--limit', 60)), skip = Number(arg('--skip', 0));
  const outFile = arg('--out', '/tmp/pubcom-deep.json');
  const rows = fs.readFileSync(path.join(DATA, 'intake', 'yobo.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const todo = rows.filter((r) => !r.pubcom_url).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(skip, skip + limit);
  console.error(`${todo.length} 件を探す`);
  const res = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  const queue = [...todo];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let r; (r = queue.shift());) {
      const hit = await find([r.top_url, r.page_url]);
      res[r.id] = hit ? { url: hit.url, title: hit.title, kind: hit.kind, found_at: today() } : { url: null, tried_at: today() };
      console.error(r.id, hit ? hit.url : '-');
      fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
    }
  }));
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  console.error('found', Object.values(res).filter((v) => v.url).length, '/', Object.keys(res).length);
}
main();
