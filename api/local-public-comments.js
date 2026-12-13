// 自治体の意見募集（パブリックコメント）の分類別 RSS から、いま募集中らしい案件を返す。
//   GET /api/local-public-comments?id=福島県/会津若松市
// 取りに行くのは site/data/pubcom-feeds.json にある URL だけ（利用者が URL を指定することはできない）。
const fs = require('fs');
const path = require('path');
const feeds = require('../site/data/pubcom-feeds.json');

const FETCH_TIMEOUT_MS = 8000;
const TTL_MS = 10 * 60 * 1000;
const MAX_ITEMS = 5;
const cache = new Map();

const decodeXml = (v) => String(v || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .trim();
const tag = (item, name) => {
  const m = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return decodeXml(m && m[1]);
};
const isWebUrl = (u) => /^https?:\/\/[^\s]+$/i.test(u);

// 和暦・西暦の日付を ISO にする
const eraYear = (era, y) => (era ? ({ 令和: 2018, 平成: 1988, 昭和: 1925 }[era] + (y === '元' ? 1 : +y)) : +y);
const iso = (y, m, d) => `${y}-${String(+m).padStart(2, '0')}-${String(+d).padStart(2, '0')}`;
// 年を省いた終わりの日（「令和8年11月13日から12月14日まで」）は、始めの年を引き継ぐ（終わりが前なら翌年）
const DATE_RE = /(?:(令和|平成)?\s*(元|\d{1,4})\s*(?:\(\s*\d{4}\s*\))?\s*年\s*(?:\(\s*\d{4}\s*年?\s*\)\s*)?)?(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
const KEY_RE = /(?:意見(?:募集|公募|提出)?期間|提出期間|実施期間|募集期間|公募期間|受付期間|提出期限|募集期限|締め?切(?:り)?|期限)/g;
function findDeadline(text) {
  const t = String(text).normalize('NFKC').replace(/\s+/g, ' ');
  let best = '';
  for (const k of t.matchAll(KEY_RE)) {
    const seg = t.slice(k.index, k.index + 90).split('。')[0];
    let year = 0; let prev = '';
    const dates = [];
    for (const m of seg.matchAll(DATE_RE)) {
      if (m[2]) year = eraYear(m[1], m[2]);
      if (!year || year < 2000) continue; // 西暦4桁か和暦だけ（「7年」のような元号なしの略記は読まない）
      let d = iso(year, m[3], m[4]);
      if (!m[2] && prev && d < prev) { year += 1; d = iso(year, m[3], m[4]); }
      dates.push(d); prev = d;
    }
    // 始めと終わりが読めたときだけ、終わりを締切とする（日付が1つだけのときは、始めか終わりか分からない）
    if (dates.length >= 2 || (dates.length === 1 && /まで|必着|締切|期限/.test(seg))) best = dates[dates.length - 1];
  }
  return best;
}
// 日本時間の今日（YYYY-MM-DD）
const today = (now = Date.now()) => new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);

// 意見募集の案件らしいか（広報・報道発表・結果の公表などを除く）
const IS_CASE = /パブリック・?コメント|意見募集|意見公募|意見を募集|ご意見|町民コメント|市民コメント|県民コメント|素案|（案）|\(案\)/;
const NOT_CASE = /結果|終了しました|実施結果|ご意見と回答|過去|手続|制度/;
const candidates = (xml) => [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((m) => ({
  title: tag(m[1], 'title'), url: tag(m[1], 'link'), desc: tag(m[1], 'description'),
})).filter((i) => i.title && isWebUrl(i.url) && IS_CASE.test(i.title) && !NOT_CASE.test(i.title));

async function pageText(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'chinjo-action (public comment list)' } });
    if (!r.ok) return '';
    return (await r.text()).slice(0, 300000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  } catch { return ''; }
}

// 締切が読めて、今日以降のものだけを「募集中」として返す（案件のページに書かれた期間を読む）
async function parse(xml, now = Date.now()) {
  const t = today(now);
  const list = candidates(xml).slice(0, 8);
  const out = await Promise.all(list.map(async (i) => {
    let deadline = findDeadline(`${i.title} ${i.desc}`);
    if (!deadline) deadline = findDeadline(await pageText(i.url));
    return { title: i.title, url: i.url, deadline };
  }));
  return out.filter((i) => i.deadline && i.deadline >= t).slice(0, MAX_ITEMS);
}

// RSS がない自治体：週1回の差分の調べ（scripts/intake/pubcom-watch.js）が書く site/data/state/pubcom-open.json を読む
const readOpen = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data/state/pubcom-open.json'), 'utf8')); } catch { return { items: {} }; } };

const handler = async (req, res) => {
  if (req.method && req.method !== 'GET') { res.status(405).json({ error: 'Method Not Allowed' }); return; }
  const id = typeof req.query?.id === 'string' ? req.query.id.slice(0, 80) : '';
  const url = Object.prototype.hasOwnProperty.call(feeds, id) && id[0] !== '_' ? feeds[id] : '';
  if (!url) {
    const open = readOpen();
    const t = today();
    const own = Object.prototype.hasOwnProperty.call(open.items || {}, id) ? open.items[id] : [];
    const all = own.filter((i) => i.deadline >= t && isWebUrl(i.url));
    const items = all.slice(0, MAX_ITEMS);
    res.setHeader('Cache-Control', 's-maxage=3600');
    // total：いま募集中の案件の数（items は最大5件。5件を超えるときは、画面から /public-comment の一覧へ案内する）
    res.status(items.length ? 200 : 404).json({ items, total: all.length, via: 'weekly', checked: open.checked || '' });
    return;
  }
  try {
    let hit = cache.get(id);
    if (!hit || Date.now() - hit.at > TTL_MS) {
      const r = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { 'User-Agent': 'chinjo-action (public comment list)' } });
      if (!r.ok) throw new Error(`feed returned ${r.status}`);
      hit = { xml: await r.text(), at: Date.now() };
      cache.set(id, hit);
    }
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({ items: await parse(hit.xml, Date.now()), feed: url });
  } catch (error) {
    console.error('Failed to load local public comments:', error);
    res.status(502).json({ error: 'Public comment feed is unavailable' });
  }
};

module.exports = handler;
module.exports.parse = parse;
module.exports.IS_CASE = IS_CASE;
module.exports.NOT_CASE = NOT_CASE;
module.exports.pageText = pageText;
module.exports.today = today;
module.exports.findDeadline = findDeadline;
module.exports.resetCache = () => cache.clear();
