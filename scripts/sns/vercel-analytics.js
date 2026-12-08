#!/usr/bin/env node
// Vercel Web Analytics の数字を API で取る（https://vercel.com/docs/analytics/web-analytics-api ）。
//   node scripts/sns/vercel-analytics.js            … 直近7日の訪問者・ページビューと、よく見られたページ（上位20）
//   node scripts/sns/vercel-analytics.js --days 30
// トークンは環境変数 VERCEL_TOKEN で渡す（リポジトリ・チャットに書かない）。Hobby プランで使えるかは、まずこれで試す。
'use strict';
const API = 'https://api.vercel.com/v1/query/web-analytics';
const PROJECT = process.env.VERCEL_PROJECT || 'chinjo-action';
const SLUG = process.env.VERCEL_SLUG || 'shin1007s-projects';

async function q(path, params) {
  const u = new URL(API + path);
  for (const [k, v] of Object.entries({ projectId: PROJECT, slug: SLUG, ...params })) u.searchParams.set(k, v);
  const res = await fetch(u, { headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` } });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${path}：${body.slice(0, 300)}`);
  return JSON.parse(body);
}

async function main() {
  if (!process.env.VERCEL_TOKEN) throw new Error('環境変数 VERCEL_TOKEN がありません');
  const i = process.argv.indexOf('--days');
  const days = i > 0 ? +process.argv[i + 1] : 7;
  const day = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
  const range = { since: day(days), until: day(0) };
  const daily = await q('/visits/aggregate', { ...range, by: 'day' });
  const pages = await q('/visits/aggregate', { ...range, by: 'requestPath', limit: 20 });
  const refs = await q('/visits/aggregate', { ...range, by: 'referrerHostname', limit: 10 });
  const sum = daily.data.reduce((a, r) => ({ pv: a.pv + r.pageviews, v: a.v + r.visitors }), { pv: 0, v: 0 });
  console.log(`${range.since}〜${range.until}：ページビュー ${sum.pv}／訪問者（日ごとの合計）${sum.v}`);
  console.log('\n日ごと');
  for (const r of daily.data) console.log(`  ${r.timestamp.slice(0, 10)}  PV ${r.pageviews}  訪問者 ${r.visitors}`);
  console.log('\nよく見られたページ');
  for (const r of pages.data) console.log(`  ${String(r.pageviews).padStart(5)}  ${r.requestPath}`);
  console.log('\nどこから来たか');
  for (const r of refs.data) console.log(`  ${String(r.visitors).padStart(5)}  ${r.referrerHostname || '（直接）'}`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
