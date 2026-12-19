#!/usr/bin/env node
// 自治体・「その他」の機関の募集中の案件の、受付締切の「時刻」を、案件の元のページ（文字だけ）から読んで、台帳（site/data/pubcom/items.jsonl）の deadline_time（HH:MM）に書く。
//   node scripts/intake/pubcom-local-time.js [--limit N]
// 締切の日付（台帳の deadline）と同じ日付の直後に、時刻（「午後5時」「17時15分」「17:00」）が書いてあるときだけ採る。
// 同じ日付の直後に違う時刻が複数あるとき・「0時0分」・読めないときは採らない（読めなかった案件は time_checked に日付を書き、読み直さない）。
// 画像・動画・スクリプトは読まない（HTMLの本文だけ。1ホスト1.5秒おき）。
'use strict';
const db = require('./pubcom-db.js');

const UA = 'chinjo-action (public comment deadline time, page text only; https://chinjo-action.vercel.app)';
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[：]/g, ':');
const flat = (h) => z2h(String(h).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' '));

// 日付の書き方：2026年12月25日／令和8年12月25日／R8.12.25／2026/12/25／12月25日
function dateRes(deadline) {
  const [y, m, d] = deadline.split('-').map(Number);
  const r = y - 2018;
  const sep = '\\s*';
  return [
    new RegExp(`(?:${y}|令和${r === 1 ? '(?:1|元)' : r})${sep}年${sep}0?${m}${sep}月${sep}0?${d}${sep}日`, 'g'),
    new RegExp(`(?:${y}|R${r}|r${r})${sep}[./／-]${sep}0?${m}${sep}[./／-]${sep}0?${d}(?!\\d)`, 'g'),
    new RegExp(`(?<![\\d年])0?${m}${sep}月${sep}0?${d}${sep}日`, 'g'),
  ];
}
const TIME = /^[\s（(【\[]*(?:[月火水木金土日]曜?日?)?[）)】\]\s]*(?:から|[～〜~]|まで|必着|消印有効|締切|締め切り|期限|受付|郵送|当日|※)*[\s（(]*(?:の)?\s*(午前|午後)?\s*(\d{1,2})\s*(?:時\s*(?:(\d{1,2})\s*分)?|:(\d{2}))/;

function timeOf(html, deadline) {
  const t = flat(html);
  const found = new Set();
  for (const re of dateRes(deadline)) {
    let m;
    while ((m = re.exec(t))) {
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40);
      const x = TIME.exec(after);
      if (!x) continue;
      let h = +x[2];
      const min = +(x[3] || x[4] || 0);
      if (x[1] === '午後' && h < 12) h += 12;
      if (x[1] === '午前' && h === 12) h = 0;
      if (h > 24 || min > 59 || (h === 24 && min)) continue;
      if (h === 24) { h = 23; } // 「24時」は日付の終わり。23:59 には直さず採らない
      if (h === 23 && x[2] === '24') continue;
      if (h === 0 && min === 0) continue;
      found.add(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
    }
    if (found.size) break; // 一番はっきりした書き方で見つかったら、それで決める
  }
  return found.size === 1 ? [...found][0] : '';
}

function decode(buf, ct) {
  const head = Buffer.from(buf).subarray(0, 4096).toString('latin1');
  const cs = (/charset=["']?([\w-]+)/i.exec(ct || '') || /charset=["']?([\w-]+)/i.exec(head) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

async function main() {
  const li = process.argv.indexOf('--limit');
  const limit = li > 0 ? +process.argv[li + 1] : Infinity;
  const now = db.today();
  const items = db.load();
  const todo = items.filter((i) => i.source !== 'egov' && i.status === 'open' && i.deadline >= now && !i.deadline_time && !i.time_checked && /^https?:/.test(i.url) && !/\.(pdf|docx?|xlsx?)(\?|$)/i.test(i.url)).slice(0, limit);
  const lastHit = new Map();
  let got = 0; let none = 0; let failed = 0; let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const i = todo[next++];
      const host = new URL(i.url).host;
      const wait = (lastHit.get(host) || 0) + 1500 - Date.now();
      lastHit.set(host, Math.max(Date.now(), lastHit.get(host) || 0) + 1500);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        const r = await fetch(i.url, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': UA, 'Accept-Language': 'ja', Accept: 'text/html' }, redirect: 'follow' });
        if (!r.ok) throw new Error(r.status);
        if (!/html|text/i.test(r.headers.get('content-type') || 'text/html')) { i.time_checked = now; none++; continue; }
        const buf = new Uint8Array(await r.arrayBuffer()).subarray(0, 3000000);
        const hm = timeOf(decode(buf, r.headers.get('content-type')), i.deadline);
        if (hm) { i.deadline_time = hm; got++; } else { i.time_checked = now; none++; }
      } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  db.save(items);
  db.exportAll(now);
  console.log(`元のページを${todo.length}件読み、時刻が読めたもの ${got}件、読めなかったもの ${none}件、取得に失敗したもの ${failed}件`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { timeOf };
