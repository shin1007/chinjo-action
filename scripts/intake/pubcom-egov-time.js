#!/usr/bin/env node
// 国（e-Gov）の募集中の案件の、受付締切の「時刻」を、案件の詳細ページから読んで、台帳（site/data/pubcom/items.jsonl）の deadline_time（HH:MM）に書く。
//   node scripts/intake/pubcom-egov-time.js [--limit N]
// 一覧ページ（pubcom-egov-open.js）の「次へ」は、手元の環境で応答が返らないことがあるので、案件ごとの詳細ページ（文字だけ）を1.5秒おきに読む。
// すでに読んだ案件（deadline_time か time_checked がある）は読み直さない。「0時0分」は、日付だけの表記と区別できないので、時刻としては使わない。
'use strict';
const db = require('./pubcom-db.js');
const { isoTime } = require('./pubcom-egov-open.js');

const UA = 'chinjo-action (e-Gov public comment, detail text only; https://chinjo-action.vercel.app)';
const flat = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// 詳細ページの本文から、締切の時刻（HH:MM）。読めない・0:00 は空
function timeOf(html) {
  const t = flat(html);
  const i = t.indexOf('受付締切日時');
  const hm = i < 0 ? '' : isoTime(t.slice(i));
  return hm === '00:00' ? '' : hm;
}

async function main() {
  const li = process.argv.indexOf('--limit');
  const limit = li > 0 ? +process.argv[li + 1] : Infinity;
  const now = db.today();
  const items = db.load();
  const todo = items.filter((i) => i.source === 'egov' && i.deadline >= now && !i.deadline_time && !i.time_checked && /PCMMSTDETAIL/.test(i.url)).slice(0, limit);
  let got = 0; let none = 0; let failed = 0;
  for (const i of todo) {
    try {
      const r = await fetch(i.url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(r.status);
      const hm = timeOf(await r.text());
      if (hm) { i.deadline_time = hm; got++; } else { i.time_checked = now; none++; }
    } catch { failed++; }
    await new Promise((r) => setTimeout(r, 1500));
  }
  db.save(items);
  db.exportAll(now);
  console.log(`詳細ページを${todo.length}件読み、時刻が読めたもの ${got}件、読めなかった（0時0分を含む）もの ${none}件、取得に失敗したもの ${failed}件`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { timeOf };
