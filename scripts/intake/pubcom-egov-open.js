#!/usr/bin/env node
// 国（e-Gov のパブリック・コメント）の「募集中」の案件を、一覧ページから読んで、案件の台帳（site/data/pubcom/items.jsonl）に書き足す。
//   node scripts/intake/pubcom-egov-open.js [--file 一覧のHTML ...]   # --file を付けると、ネットワークには出ず、そのファイルを読む
// pubcom-egov.js（毎日の新着 RSS。十数件だけ）が、取り込みを始める前に始まった募集を拾えていないので、その穴を埋めるために、一度だけ（必要なときに）使う。
// 一覧は公示日の新しい順に20件ずつ。募集中の案件がなくなるまで（2ページ続けて 0 件で）読む。1.5秒おきに、このサイトだと名乗って読む。
'use strict';
const fs = require('fs');
const db = require('./pubcom-db.js');
const { cleanAgency } = require('./pubcom-egov.js');

const UA = 'chinjo-action (e-Gov public comment open list, one-time; https://chinjo-action.vercel.app)';
const LIST = 'https://public-comment.e-gov.go.jp/pcm/list';
const MAX_PAGES = 40;
const text = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
const isoDate = (s) => { const m = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(s || ''); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };

// 「受付締切日時 2027年1月18日23時59分」の時刻（HH:MM）。読めなければ空
const isoTime = (s) => { const m = /受付締切日時\s*\d{4}年\d{1,2}月\d{1,2}日\s*(\d{1,2})時(?:\s*(\d{1,2})分)?/.exec(s || ''); return m ? `${m[1].padStart(2, '0')}:${(m[2] || '0').padStart(2, '0')}` : ''; };

// 一覧の1ページから、案件を取り出す（状態 status は「募集中」「結果公示」など）
function parsePage(html) {
  return String(html).split('egovui-link-area-cursor').slice(1).map((blk) => {
    const id = (/PCMMSTDETAIL&(?:amp;)?id=(\d+)/.exec(blk) || [])[1];
    const title = text((/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(blk) || [])[1] || '');
    const status = text((/egovui-comment-status[^>]*>([\s\S]*?)<\/span>/.exec(blk) || [])[1] || '');
    const flat = text(blk);
    return { id, title, status, deadline: isoDate(flat.slice(flat.indexOf('受付締切日時'))), time: isoTime(flat.slice(flat.indexOf('受付締切日時'))), agency: (/所管省庁\s*(.+?)(?:\s*$|\s+<)/.exec(flat) || [])[1] || '' };
  }).filter((i) => i.id && i.title);
}

// 一覧は、最初のページを GET で開いて Cookie（セッション）を受け取り、「次へ」を POST で送って進む（e-Gov の画面と同じ手順）
let cookie = '';
async function fetchPage(page) {
  const headers = { 'User-Agent': UA };
  let r;
  if (page === 1) {
    r = await fetch(`${LIST}?CLASSNAME=PCMMSTLIST&Mode=0`, { signal: AbortSignal.timeout(30000), headers });
    cookie = (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map((c) => c.split(';')[0]).join('; ');
  } else {
    const body = new URLSearchParams({ CLASSNAME: 'PCMMSTLIST', Page: String(page - 1), LastPage: String(page - 1), Mode: '0', Type: '0', Bunya: '', Husho: '', rdoSEARCH4: '', bMode: '0', button: 'next', sortItem: '0', sortButton: '1', ids: '', ide: '', rds: '', rde: '', dspcnt: '20', focusPos: '', totalPage: '999', keyword: '', keywordOr: '0' });
    r = await fetch(LIST, { method: 'POST', body, signal: AbortSignal.timeout(30000), headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie } });
  }
  if (!r.ok) throw new Error(`e-Gov list page ${page} returned ${r.status}`);
  return r.text();
}

async function main() {
  const fi = process.argv.indexOf('--file');
  const files = fi > 0 ? process.argv.slice(fi + 1) : null;
  const now = db.today();
  const items = db.load();
  const before = items.length;
  let read = 0; let open = 0; let empty = 0;
  for (let page = 1; page <= (files ? files.length : MAX_PAGES); page++) {
    const html = files ? fs.readFileSync(files[page - 1], 'utf8') : await fetchPage(page);
    const list = parsePage(html);
    const openList = list.filter((i) => i.status === '募集中' && i.deadline && i.deadline >= now);
    read += list.length; open += openList.length;
    for (const i of openList) {
      db.upsert(items, { source: 'egov', level: '国', pref: '', org: cleanAgency(i.agency), title: i.title, url: `https://public-comment.e-gov.go.jp/servlet/Public?CLASSNAME=PCMMSTDETAIL&id=${i.id}&Mode=0`, deadline: i.deadline, ...(i.time ? { deadline_time: i.time } : {}) }, now);
    }
    empty = openList.length ? 0 : empty + 1;
    if (!list.length || empty >= 2) break;
    if (!files) await new Promise((r) => setTimeout(r, 1500));
  }
  db.save(items);
  const out = db.exportAll(now);
  console.log(`e-Gov の一覧から ${read}件を読み、募集中は ${open}件。台帳に${items.length - before}件を足しました（台帳 ${out.items.length}件、募集中 ${out.open.items.length}件）`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { isoTime, parsePage };
