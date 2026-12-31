#!/usr/bin/env node
// 意見募集（パブリックコメント）の案件の台帳。国・都道府県・市区町村・その他の案件を 1 案件 1 行で持つ。
//   node scripts/intake/pubcom-db.js migrate   # 旧 site/data/state/pubcom-open.json から台帳を作る（最初の1回）
//   node scripts/intake/pubcom-db.js export    # 台帳から公開用のファイルを作り直す
//   node scripts/intake/pubcom-db.js stats
// 台帳：site/data/pubcom/items.jsonl（終わった案件・除外した案件も残す。公開しない）
// 公開用：site/data/pubcom/open.json（いま募集中のものだけ。/public-comment が読む）
//         site/data/state/pubcom-open.json（自治体ごとの形。api/local-public-comments.js が読む）
// 取り込む側（pubcom-watch.js・pubcom-egov.js など）は upsert() で書き足すだけ。除外の規則はここ（classify）にだけ置く。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const tags = require('./pubcom-tags.js');

const ROOT = path.join(__dirname, '..', '..');
const DB = path.join(ROOT, 'site/data/pubcom/items.jsonl');
const OPEN = path.join(ROOT, 'site/data/pubcom/open.json');
const COUNTS = path.join(ROOT, 'site/data/pubcom/counts.json');
const OPEN_BY_ORG = path.join(ROOT, 'site/data/state/pubcom-open.json');

const LEVELS = ['国', '都道府県', '市区町村', 'その他'];
const SOURCES = ['egov', 'other-page', 'local-page', 'local-rss', 'local-news', 'manual'];

// 案件の題名ではなく、一覧・説明のページの題名（「パブリックコメント一覧」「現在意見募集中の案件」など）
const GENERIC = /^(?:令和\d+|\d{4})年度\s*パブリック・?コメント$|^.{1,8}のパブリック・?コメント$|一覧|実施状況|パブリック・?コメントの状況|今年度の状況|現在.*(?:案件|パブリック)|募集中の案件|募集中のもの|募集中の計画|募集予定|今後実施|実施中の案件|募集終了案件|パブリック・?コメント案件$|意見募集中$|^パブリック・?コメント(?:の募集|について)?$|^パブリック・?コメント（|^市民コメントの募集$|募集中または/;
// 「いま募集中」ではないもの（予告・準備中・実施予定）
const NOT_YET = /予告|【準備中】|実施予定/;
// 締切が半年より先のものは、日付の読み違いの疑いがある
const MAX_DAYS = 180;

const today = (now = Date.now()) => new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const isWebUrl = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || ''));
const makeId = (url) => `u${crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 12)}`;

// 自治体ID（「三重県/熊野市」「北海道/@」）から、区分・都道府県・機関名
function fromOrgId(id) {
  const [pref, name] = String(id).split('/');
  return name === '@' ? { level: '都道府県', pref, org: pref } : { level: '市区町村', pref, org: `${pref} ${name}` };
}

function load(file = DB) {
  try { return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { return []; }
}
function save(items, file = DB) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sorted = [...items].sort((a, b) => (a.first_seen || '').localeCompare(b.first_seen || '') || a.id.localeCompare(b.id));
  fs.writeFileSync(file, sorted.map((i) => JSON.stringify(i)).join('\n') + '\n');
}

// 分野（field。複数）と種類（type）を付け直す（規則は pubcom-tags.js）
function tagAll(items) {
  for (const i of items) Object.assign(i, tags.tag(i));
  return items;
}

// 同じ案件かどうかを見る題名：全角半角・空白・「（別ウインドウで開く）」の違いを無くす（竹富町の「１１次」と「11次」が2行になっていた）
const normTitle = (t) => String(t || '').normalize('NFKC').replace(/[（(]\s*別(?:ウインドウ|ウィンドウ|窓)[^）)]*[）)]/g, '').replace(/\s+/g, '').toLowerCase();

// 画面に出す題名：「（別ウインドウで開く）」・先頭の「[お知らせ]」や番号・全角の英数字・余計な空白を整える（台帳の題名は元のまま）
const cleanTitle = (t) => String(t || '')
  .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  .replace(/[（(]\s*別(?:ウインドウ|ウィンドウ|窓)[^）)]*[）)]/g, '')
  .replace(/^\s*(?:[\[［【](?:お知らせ|新着|重要|NEW)[\]］】]\s*)+/i, '')
  .replace(/^\s*No\.?\s*\d+[\s.．:：、-]*/i, '')
  .replace(/^\s*\d{1,3}[.．、\s]\s*(?=[^\d年月日])/, '')
  .replace(/[\s　]+/g, ' ')
  .trim();

// 広域連合は、構成する自治体のある都道府県の案件として扱う（区分「その他」から「都道府県」へ移す）。
// 機関名が都道府県名で始まるもの（○○県後期高齢者医療広域連合）はその都道府県、そうでないものは下の表で決める。
// 表にも名前にも都道府県が出てこない広域連合は、割り当てずに「その他」に残す。
const PREFS = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
const KOUIKI_PREFS = {
  // 構成団体：2府6県4政令市（京都府の案内 https://www.pref.kyoto.jp/kansaikouiki/index.html 。奈良県は2024年4月に全部参加）
  関西広域連合: ['滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '徳島県'],
  // 後志（しりべし）管内の町村でつくる広域連合（北海道後志総合振興局の管内）
  後志広域連合: ['北海道'],
};
function kouikiPrefs(org) {
  const name = String(org || '');
  if (!/広域連合/.test(name)) return [];
  if (KOUIKI_PREFS[name]) return KOUIKI_PREFS[name];
  const p = PREFS.find((x) => name.startsWith(x));
  return p ? [p] : [];
}
function assignKouiki(items) {
  for (const i of items) {
    if (i.level !== 'その他') continue;
    const ps = kouikiPrefs(i.org);
    if (!ps.length) continue;
    i.level = '都道府県';
    i.pref = ps[0];
    if (ps.length > 1) i.prefs = ps; else delete i.prefs;
  }
  return items;
}

// 状態を決める：closed（締切が過ぎた）／excluded（載せないもの。理由つき）／open（いま募集中）。同じ機関・同じ題名は、先に見たほうだけ残す
function classify(items, now = today()) {
  const seen = new Set();
  // 重なったときは、スマホ用の /sp/ の URL より、ふつうの URL を、締切の時刻が読めているほうを残す
  const mobile = (i) => (/\/sp\//.test(i.url || '') ? 1 : 0) + (i.deadline_time ? 0 : 0.5);
  const ordered = [...items].sort((a, b) => mobile(a) - mobile(b) || (a.first_seen || '').localeCompare(b.first_seen || '') || a.id.localeCompare(b.id));
  for (const i of ordered) {
    delete i.reason;
    if (!isWebUrl(i.url) || !i.title) { i.status = 'excluded'; i.reason = 'bad-url-or-title'; continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.deadline || '')) { i.status = 'excluded'; i.reason = 'no-deadline'; continue; }
    if (i.deadline < now) { i.status = 'closed'; continue; }
    if (GENERIC.test(i.title)) { i.status = 'excluded'; i.reason = 'generic-title'; continue; }
    if (NOT_YET.test(i.title)) { i.status = 'excluded'; i.reason = 'not-yet-open'; continue; }
    if (daysBetween(now, i.deadline) > MAX_DAYS) { i.status = 'excluded'; i.reason = 'far-deadline'; continue; }
    const key = `${i.org}\n${normTitle(i.title)}`;
    if (seen.has(key)) { i.status = 'excluded'; i.reason = 'duplicate'; continue; }
    seen.add(key);
    i.status = 'open';
  }
  return tagAll(assignKouiki(items));
}

// 1案件を書き足す（URL が同じなら更新）。item：{ source, level, pref?, org, org_id?, title, url, deadline, [kind], [agency] }
function upsert(items, item, now = today()) {
  if (!LEVELS.includes(item.level)) throw new Error(`level: ${item.level}`);
  if (!SOURCES.includes(item.source)) throw new Error(`source: ${item.source}`);
  const id = makeId(item.url);
  const old = items.find((i) => i.id === id);
  if (old) { Object.assign(old, item, { id, first_seen: old.first_seen, last_seen: now }); return old; }
  const rec = { id, ...item, first_seen: item.first_seen || now, last_seen: now };
  items.push(rec);
  return rec;
}

// 公開用のファイルを作る
function buildOpen(items, now = today()) {
  const open = items.filter((i) => i.status === 'open');
  const list = open.map((i) => ({ level: i.level, pref: i.pref || '', org: i.org, title: cleanTitle(i.title), url: i.url, deadline: i.deadline, ...(i.first_seen ? { seen: i.first_seen } : {}), ...(i.deadline_time ? { time: i.deadline_time } : i.time_checked ? { tchecked: 1 } : {}), ...(i.prefs && i.prefs.length > 1 ? { prefs: i.prefs } : {}), field: i.field || [], type: i.type || 'その他', ...(i.kind ? { kind: i.kind } : {}) }))
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.org.localeCompare(b.org, 'ja'));
  const byOrg = {};
  for (const i of open) if (i.org_id && i.source !== 'local-rss') (byOrg[i.org_id] ||= []).push({ title: i.title, url: i.url, deadline: i.deadline, first_seen: i.first_seen });
  const ordered = Object.fromEntries(Object.entries(byOrg).sort(([a], [b]) => a.localeCompare(b)));
  // （local-rss の案件は、api/local-public-comments.js が RSS から直接読むので、自治体ごとのファイルには入れない）
  // 画面の絞り込みの選択肢と、サイトのテーマ（陳情・要望をつくる画面）へのリンクも、open.json に入れる
  return { open: { checked: now, fields: tags.FIELD_NAMES, types: tags.TYPE_NAMES, items: list }, byOrg: { items: ordered, checked: now } };
}

// トップの地域入力が使う、募集中の締切だけの軽い一覧（open.json は大きいのでトップでは読まない）。
// 国（nat）・その他＝独立行政法人など（oth）は全員に関係する。都道府県は広域連合なら複数の県。市区町村は 県 → 市区町村名。
// 件数は「締切が今日以降」を画面で数える（日がたっても古い件数にならないように、締切の日付を持つ）
function buildCounts(list, now = today()) {
  const out = { checked: now, nat: [], oth: [], pref: {}, muni: {} };
  for (const i of list) {
    if (i.level === '国') out.nat.push(i.deadline);
    else if (i.level === 'その他') out.oth.push(i.deadline); // 独立行政法人など（/public-comment では「国」と別の区分）
    else if (i.level === '都道府県') for (const p of (i.prefs && i.prefs.length ? i.prefs : [i.pref])) (out.pref[p] ||= []).push(i.deadline);
    else ((out.muni[i.pref] ||= {})[i.org.replace(i.pref, '').trim()] ||= []).push(i.deadline);
  }
  out.nat.sort();
  out.oth.sort();
  for (const v of Object.values(out.pref)) v.sort();
  for (const m of Object.values(out.muni)) for (const v of Object.values(m)) v.sort();
  return out;
}

function exportAll(now = today()) {
  const items = classify(load(), now);
  save(items);
  const { open, byOrg } = buildOpen(items, now);
  fs.writeFileSync(OPEN, JSON.stringify(open) + '\n');
  require('./pubcom-static.js').apply(open); // JS を使わない読み手のために、締切が近い上位10件を /public-comment の HTML にも書く
  fs.writeFileSync(OPEN_BY_ORG, JSON.stringify(byOrg, null, 1) + '\n');
  fs.writeFileSync(COUNTS, JSON.stringify(buildCounts(open.items, now)) + '\n');
  return { items, open, byOrg };
}

module.exports = { kouikiPrefs, assignKouiki, KOUIKI_PREFS, normTitle, cleanTitle, tags, LEVELS, SOURCES, GENERIC, NOT_YET, MAX_DAYS, DB, OPEN, COUNTS, buildCounts, OPEN_BY_ORG, today, makeId, fromOrgId, load, save, classify, upsert, buildOpen, exportAll };

if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'migrate') {
    const old = JSON.parse(fs.readFileSync(OPEN_BY_ORG, 'utf8'));
    const items = load();
    for (const [id, list] of Object.entries(old.items || {})) {
      for (const x of list) upsert(items, { source: 'local-page', ...fromOrgId(id), org_id: id, title: x.title, url: x.url, deadline: x.deadline, first_seen: x.first_seen }, old.checked || today());
    }
    save(items);
    console.log('台帳に', items.length, '件');
  } else if (cmd === 'export') {
    const { items, open } = exportAll();
    console.log('台帳', items.length, '件、募集中', open.items.length, '件');
  } else if (cmd === 'stats') {
    const items = classify(load());
    const c = {};
    for (const i of items) { const k = `${i.status}${i.reason ? `:${i.reason}` : ''}`; c[k] = (c[k] || 0) + 1; }
    console.log(items.length, c);
  } else {
    console.error('使い方: node scripts/intake/pubcom-db.js migrate|export|stats');
    process.exit(1);
  }
}
