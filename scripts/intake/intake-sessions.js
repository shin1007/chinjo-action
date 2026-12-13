#!/usr/bin/env node
// 陳情の受け付け方DB（site/data/intake/chinjo.jsonl）の根拠の一文から、定例会が開かれる月を読み取って sessions に入れる（#722）。
// 例：「各定例会（3月、6月、9月、12月）開会日の1週間前まで」→ sessions: "3・6・9・12"
// 根拠は、読み取った一文と同じ出どころ（URL・確認日・経路）で sources に from: intake-sessions として残す。何度流しても同じ結果になる。
// 読み違いを避けるため、次のものは入れない：
//   - 「定例」の語が近くにない月の並び
//   - 「前月（2月・5月・8月・11月）」のように、定例会の月ではない月の並び
//   - 4つ（「年3回」などと書いてあればその数）でない並び（「2・3月、6月、9月、11・12月」のように会期が月をまたぐもの）
// 使い方：node scripts/intake/intake-sessions.js [--apply]（付けなければ一覧を出すだけ）
'use strict';
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'site', 'data', 'intake', 'chinjo.jsonl');
const FROM = 'intake-sessions';
const KANJI_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

const half = (t) => t.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));

// 月の並び（区切りは「、」「・」「，」「,」「及び」「と」）。末尾は必ず「月」
const LIST = /(?:\d{1,2}月?\s*(?:、|・|，|,|及び|と)\s*){2,5}\d{1,2}月/g;

function monthsOf(text) {
  const t = half(text || '');
  for (const m of t.matchAll(LIST)) {
    const before = t.slice(Math.max(0, m.index - 25), m.index);
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 25);
    if (!/定例/.test(before + after)) continue;
    if (/前月[（(]?\s*$/.test(before)) continue;
    const nums = [...m[0].matchAll(/\d{1,2}/g)].map((x) => Number(x[0]));
    if (nums.some((n) => n < 1 || n > 12)) continue;
    const uniq = [...new Set(nums)].sort((a, b) => a - b);
    if (uniq.length !== nums.length) continue;
    const times = (t.match(/年\s*(\d|[一二三四五六])\s*回/) || [])[1];
    const want = times ? (KANJI_NUM[times] || Number(times)) : 4;
    if (uniq.length !== want) continue;
    return uniq.join('・');
  }
  return '';
}

function main() {
  const apply = process.argv.includes('--apply');
  const lines = fs.readFileSync(FILE, 'utf8').split('\n');
  let found = 0;
  let changed = 0;
  const out = lines.map((line) => {
    if (!line.trim()) return line;
    const r = JSON.parse(line);
    const before = JSON.stringify(r);
    r.sources = (r.sources || []).filter((s) => s.from !== FROM);
    delete r.sessions;
    // 公式サイト・事務局の回答を先に見る。機械で読み取っただけの一文は、その経路のまま残す（作成画面では「自動で読み取り」と出る）
    const rank = { official_site: 0, office_reply: 1, auto_extract: 2 };
    const cands = r.sources.filter((s) => s.quote && s.checked_at && s.route in rank)
      .sort((a, b) => rank[a.route] - rank[b.route]);
    for (const s of cands) {
      const months = monthsOf(s.quote);
      if (!months) continue;
      r.sessions = months;
      r.sources.push({ fields: ['sessions'], quote: s.quote, url: s.url, checked_at: s.checked_at, route: s.route, confidence: s.confidence || 'likely', from: FROM });
      found++;
      if (!apply) console.log(`${r.id}\t${months}\t${s.route}\t${s.quote.slice(0, 60)}`);
      break;
    }
    // sessions は deadline のすぐ後（なければ sources の前）に置く
    if (r.sessions) {
      const o = {};
      const at = 'deadline' in r ? 'deadline' : null;
      for (const [k, v] of Object.entries(r)) {
        if (k === 'sessions') continue;
        if (k === 'sources' && !at) o.sessions = r.sessions;
        o[k] = v;
        if (k === at) o.sessions = r.sessions;
      }
      if (JSON.stringify(o) !== before) changed++;
      return JSON.stringify(o);
    }
    if (JSON.stringify(r) !== before) changed++;
    return JSON.stringify(r);
  });
  console.log(`定例会の月を読み取れた議会：${found}（変わった行：${changed}）`);
  if (apply) fs.writeFileSync(FILE, out.join('\n'));
}

if (require.main === module) main();
module.exports = { monthsOf };
