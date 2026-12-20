#!/usr/bin/env node
// 国（e-Gov のパブリック・コメント）の新着の一覧（RSS）を、案件の台帳（site/data/pubcom/items.jsonl）に書き足す。毎日 1 回。
//   node scripts/intake/pubcom-egov.js [--file RSSのファイル]   # --file を付けると、ネットワークには出ず、そのファイルを読む
// RSS には新着の十数件しかないので、毎日取り込んで、見逃さないようにする。取り込んだあと、公開用のファイルも作り直す。
'use strict';
const fs = require('fs');
const api = require('../../api/public-comments.js');
const db = require('./pubcom-db.js');

const UA = 'chinjo-action (daily e-Gov public comment check; https://chinjo-action.vercel.app)';

// 問合せ先（「金融庁 Tel：03-… 銀行・証券監督局…」「厚生労働省… 03-5253-1111 内線8055」）から、省庁・部局の名前だけ取る
// e-Gov の一覧の最後の案件では、所管省庁のあとにページ送り（「表示ページ 1 2 3 … / 152」）とフッターの文字が続いてしまうので、そこから後ろは捨てる
const cleanAgency = (s) => String(s || '')
  .replace(/\s*表示ページ[\s\S]*$/, '')
  .replace(/(?<=[課室部局])\s+\S.*パブリックコメント担当$/, '') // 課名のあとに案件名と担当名が続く場合
  .replace(/[\s（(]*(?:Tel|TEL|電話)[）)]?\s*$/, '')
  .replace(/\s*(?:Tel|TEL|電話)[：:\s].*$/, '')
  .replace(/[\s（(]*0\d{1,4}-\d{1,4}-\d{3,4}.*$/, '')
  .trim() || '国の省庁';

async function main() {
  const fi = process.argv.indexOf('--file');
  const xml = fi > 0 ? fs.readFileSync(process.argv[fi + 1], 'utf8') : await fetch(api.RSS_URL, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': UA } }).then((r) => {
    if (!r.ok) throw new Error(`e-Gov RSS returned ${r.status}`);
    return r.text();
  });
  const now = db.today();
  const items = db.load();
  const before = items.length;
  const list = api.parseItems(xml);
  for (const i of list) {
    if (!i.date) continue; // 締切が読めない案件は台帳に入れない
    db.upsert(items, { source: 'egov', level: '国', pref: '', org: cleanAgency(i.agency), title: i.title, url: i.url, deadline: i.date, ...(i.category ? { kind: i.category } : {}) }, now);
  }
  db.save(items);
  const out = db.exportAll(now);
  console.log(`e-Gov ${list.length}件を読み、台帳に${items.length - before}件を足しました（台帳 ${out.items.length}件、募集中 ${out.open.items.length}件）`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { cleanAgency };
