// X（旧 Twitter）に、機能更新などの告知を自動で投稿する（告知専用のボットのアカウント用）。
// 設計：docs/SNSと広報/設計/SNS自動投稿の設計.md
//
//   node scripts/sns/post-x.js --dry-run   … 送らずに、投稿する文・文字数・検査の結果だけを出す
//   node scripts/sns/post-x.js             … 予定日が来た分を、1回の実行で最大 --max 件（既定1）投稿する
//
// 投稿の予定：site/data/state/sns-queue.jsonl（1行1件）
//   {"id":"2026-12-01-roster","text":"…","scheduled":"2026-12-01"}
// 投稿した記録：site/data/state/sns-posted.jsonl（1行1件。id・投稿の日時・X の投稿 ID・型）
// 予定がない平日の紹介：site/data/state/sns-evergreen.jsonl（scripts/sns/sns-evergreen.js で作る。陳情の項目を1つずつ紹介する型B）
//   node scripts/sns/post-x.js --report  … 投稿の数字（docs/SNSと広報/調査/X投稿の記録.csv）を型ごとにまとめて出す（API は使わない）
//
// 鍵は環境変数（GitHub の Secrets）で渡す。リポジトリには書かない。
//   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET（OAuth 1.0a の4つ）
//
// 守ること（X の自動化の規約。二次資料による。実装の前に公式ページを確かめる）：
//   返信・メンションの自動化はしない（@ を含む文は送らない）。同じ文は2度送らない。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const QUEUE = path.join(ROOT, 'site', 'data', 'state', 'sns-queue.jsonl');
const POSTED = path.join(ROOT, 'site', 'data', 'state', 'sns-posted.jsonl');
const EVERGREEN = path.join(ROOT, 'site', 'data', 'state', 'sns-evergreen.jsonl');
const ENDPOINT = 'https://api.x.com/2/tweets';
const MAX_WEIGHT = 280;
const URL_WEIGHT = 23;

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').map((l, i) => ({ l: l.trim(), i: i + 1 })).filter((x) => x.l).map((x) => {
    try { return JSON.parse(x.l); } catch (e) { throw new Error(`${path.basename(file)} の${x.i}行目が JSON ではありません`); }
  });
}

// X の文字数の数え方（twitter-text の設定を元にした近似）：URL は1つ23、
// 半角の英数字などは1、日本語などは2。上限は280。
function weightedLength(text) {
  const urls = text.match(/https?:\/\/\S+/g) || [];
  let rest = text;
  for (const u of urls) rest = rest.replace(u, '');
  let w = urls.length * URL_WEIGHT;
  for (const ch of rest) {
    const c = ch.codePointAt(0);
    const light = (c >= 0x0000 && c <= 0x10ff) || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037);
    w += light ? 1 : 2;
  }
  return w;
}

// 投稿の文の検査。問題の一覧（空なら通る）を返す。
function validate(item, seenTexts) {
  const errs = [];
  if (!item.id || typeof item.id !== 'string') errs.push('id がありません');
  if (!item.text || typeof item.text !== 'string') errs.push('text がありません');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.scheduled || '')) errs.push('scheduled は YYYY-MM-DD で書きます');
  if (item.text) {
    const w = weightedLength(item.text);
    if (w > MAX_WEIGHT) errs.push(`長すぎます（${w}/${MAX_WEIGHT}）`);
    if (/(^|[^\w])@\w/.test(item.text)) errs.push('@ を含む文は送りません（メンションの自動化は禁止）');
    if ((item.text.match(/#\S+/g) || []).length > 2) errs.push('ハッシュタグは2つまでです');
    if (seenTexts && seenTexts.has(item.text)) errs.push('同じ文が、すでに投稿されているか、予定に重なっています');
  }
  return errs;
}

// 日本時間の今日（YYYY-MM-DD）
function todayJst(now = new Date()) {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

// 投稿する分：まだ投稿していなくて、予定日が今日以前のもの（予定日が古い順）。
// 上限（2026-11-29 に運営者が決めた。URL つき1件0.20ドル）：1日3本・月20本まで（日本時間）
const DAY_CAP = 3;
const MONTH_CAP = 20;
function capLeft(posted, today) {
  const days = posted.filter((p) => p.posted_at).map((p) => jstDay(p.posted_at));
  const d = days.filter((x) => x === today).length;
  const m = days.filter((x) => x.slice(0, 7) === today.slice(0, 7)).length;
  return Math.max(0, Math.min(DAY_CAP - d, MONTH_CAP - m));
}

function pickDue(queue, posted, today, max) {
  const done = new Set(posted.map((p) => p.id));
  return queue.filter((q) => !done.has(q.id) && q.scheduled <= today)
    .sort((a, b) => (a.scheduled < b.scheduled ? -1 : a.scheduled > b.scheduled ? 1 : 0))
    .slice(0, max);
}

// ---- 予定がない日の紹介（型B）----
// 告知の予定（sns-queue.jsonl）が切れると投稿が止まる（2026-12-01〜02 に起きた）。そこで、予定のない平日（月〜金）は、
// 陳情の項目を1つ紹介する。告知のために、月の上限のうち RESERVE 本は残す。
// どの項目も1回ずつ出してから2周目に入る（139項目で約9か月）。周ごとに書き出しを変えて、同じ文を2度出さない。
const RESERVE = 4;
const EVERGREEN_VARIANTS = ['陳情の紹介', 'こんな陳情も出せます', 'この陳情を知っていますか'];
const THEME_LABEL = { dansei: '男女平等', kodomo: '子どもを守る', nihonjin: '日本人を守る', kenko: '国民の健康', shiho: '司法への参加', sonota: 'その他' };

function evergreenText(item, cycle) {
  const head = EVERGREEN_VARIANTS[cycle % EVERGREEN_VARIANTS.length];
  const scope = item.scope === 'local' ? '自治体あて' : '国あて・意見書';
  const after = item.after ? `この陳情が通ると：${item.after}\n\n` : '';
  return `${head}（${THEME_LABEL[item.theme] || item.theme}・${scope}）\n\n「${item.title}」\n\n${after}やさしい説明：\n${item.url}\n#陳情`;
}

const isWeekday = (day) => { const w = new Date(day + 'T00:00:00Z').getUTCDay(); return w >= 1 && w <= 5; };
const jstDay = (iso) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);

// 今日出す紹介を1つ選ぶ（出さない日は null）
function pickEvergreen(pool, posted, today) {
  if (!pool.length || !isWeekday(today)) return null;
  const days = posted.filter((p) => p.posted_at).map((p) => jstDay(p.posted_at));
  if (days.includes(today)) return null; // 今日はもう出した
  if (days.filter((d) => d.slice(0, 7) === today.slice(0, 7)).length >= MONTH_CAP - RESERVE) return null;
  const count = new Map();
  for (const p of posted) if (p.evergreen) count.set(p.evergreen, (count.get(p.evergreen) || 0) + 1);
  let best = null;
  for (const it of pool) {
    const c = count.get(it.id) || 0;
    if (!best || c < best.cycle) best = { item: it, cycle: c };
  }
  const { item, cycle } = best;
  return { id: `${item.id}#${cycle + 1}`, evergreen: item.id, type: 'B', text: evergreenText(item, cycle), scheduled: today };
}

// 先の予定が少ないときの知らせ（機能を足す PR で予定を足し忘れていないか）
function queueAhead(queue, posted, today) {
  const done = new Set(posted.map((p) => p.id));
  return queue.filter((q) => !done.has(q.id) && q.scheduled > today).length;
}

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// OAuth 1.0a の Authorization ヘッダー。JSON の本文は署名に含めない。
// query は GET の問い合わせの引数（署名に含める）。
function oauthHeader(method, url, keys, nonce = crypto.randomBytes(16).toString('hex'), timestamp = String(Math.floor(Date.now() / 1000)), query = {}) {
  const p = {
    oauth_consumer_key: keys.apiKey, oauth_nonce: nonce, oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: timestamp, oauth_token: keys.accessToken, oauth_version: '1.0',
  };
  const all = { ...query, ...p };
  const paramStr = Object.keys(all).sort().map((k) => `${enc(k)}=${enc(all[k])}`).join('&');
  const base = [method.toUpperCase(), enc(url), enc(paramStr)].join('&');
  const key = `${enc(keys.apiSecret)}&${enc(keys.accessSecret)}`;
  p.oauth_signature = crypto.createHmac('sha1', key).update(base).digest('base64');
  return 'OAuth ' + Object.keys(p).sort().map((k) => `${enc(k)}="${enc(p[k])}"`).join(', ');
}

async function postTweet(text, keys) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: oauthHeader('POST', ENDPOINT, keys), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`X API が ${res.status} を返しました：${body.slice(0, 300)}`);
  return JSON.parse(body).data;
}

// ---- 投稿の数字（運営者が手で入れず、ボットが取る）----
// 公式：https://docs.x.com/x-api/fundamentals/metrics （2026-12-02 確認）
//   非公開の数字（表示回数・リンクのクリック・プロフィールのクリック）は、自分の投稿で、ユーザーの認証（OAuth 1.0a）なら取れる。投稿から30日以内のみ。
//   料金：投稿の読み取り1件 0.005ドル（https://docs.x.com/x-api/getting-started/pricing 。変わることがある）。1件につき1回だけ取る。
const METRICS = path.join(ROOT, 'docs', 'SNSと広報', '調査', 'X投稿の記録.csv');
const METRICS_HEADER = '投稿日時,id,tweet_id,取得日時,経過時間,表示回数,いいね,リポスト,返信,引用,ブックマーク,リンクのクリック,プロフィールのクリック,エンゲージメント';
const MIN_AGE_H = 20; // GitHub の定期実行が遅れるので、24時間ちょうどでなく20時間から取る
const MAX_AGE_D = 30;

function recordedIds(csv) {
  return new Set(csv.split('\n').slice(1).map((l) => l.split(',')[2]).filter(Boolean));
}

function metricsDue(posted, csv, now = new Date()) {
  const done = recordedIds(csv);
  return posted.filter((p) => {
    if (!p.tweet_id || done.has(p.tweet_id)) return false;
    const h = (now - new Date(p.posted_at)) / 3600e3;
    return h >= MIN_AGE_H && h < MAX_AGE_D * 24;
  });
}

function metricsRow(p, t, now = new Date()) {
  const pub = t.public_metrics || {};
  const np = t.non_public_metrics || {};
  const v = (x) => (x === undefined || x === null ? '' : String(x));
  const h = Math.round((now - new Date(p.posted_at)) / 3600e3);
  return [p.posted_at, p.id, p.tweet_id, now.toISOString(), h, v(np.impression_count ?? pub.impression_count), v(pub.like_count), v(pub.retweet_count), v(pub.reply_count), v(pub.quote_count), v(pub.bookmark_count), v(np.url_link_clicks), v(np.user_profile_clicks), v(np.engagements)].join(',');
}

async function getTweets(ids, fields, keys) {
  const query = { ids: ids.join(','), 'tweet.fields': fields };
  const url = ENDPOINT + '?' + Object.keys(query).map((k) => `${enc(k)}=${enc(query[k])}`).join('&');
  const res = await fetch(url, { headers: { Authorization: oauthHeader('GET', ENDPOINT, keys, undefined, undefined, query) } });
  const body = await res.text();
  if (!res.ok) throw new Error(`X API が ${res.status} を返しました：${body.slice(0, 300)}`);
  return JSON.parse(body).data || [];
}

// 数字を取れなくても、投稿は止めない（知らせるだけ）
async function collectMetrics(posted, keys, dry) {
  const csv = fs.existsSync(METRICS) ? fs.readFileSync(METRICS, 'utf8') : METRICS_HEADER + '\n';
  const due = metricsDue(posted, csv);
  console.log(`数字を取る投稿：${due.length} 件${due.length ? '（' + due.map((p) => p.id).join('、') + '）' : ''}`);
  if (!due.length || dry) return;
  let data;
  try { data = await getTweets(due.map((p) => p.tweet_id), 'public_metrics,non_public_metrics', keys); }
  catch (e) {
    console.error(`非公開の数字を取れませんでした（公開の数字だけ取ります）：${e.message}`);
    try { data = await getTweets(due.map((p) => p.tweet_id), 'public_metrics', keys); }
    catch (e2) { console.error(`数字を取れませんでした：${e2.message}`); return; }
  }
  const byId = new Map(data.map((t) => [t.id, t]));
  let out = csv.endsWith('\n') ? csv : csv + '\n';
  for (const p of due) if (byId.has(p.tweet_id)) out += metricsRow(p, byId.get(p.tweet_id)) + '\n';
  fs.writeFileSync(METRICS, out);
  console.log(`記録しました：${byId.size} 件 → docs/SNSと広報/調査/X投稿の記録.csv`);
}

// ---- 型ごとのまとめ（どの型・どの時間が届いているかを見る。2週間ごとに見て、予定の型を決め直す）----
// 費用は1件0.20ドル（URL つき。docs/SNSと広報/設計/SNS自動投稿の設計.md）として、リンクのクリック1回あたりを出す。
const COST_URL = 0.2;
function report(posted, csv) {
  const byTweet = new Map(posted.map((p) => [p.tweet_id, p]));
  const lines = csv.split('\n').slice(1).filter(Boolean).map((l) => l.split(','));
  const groups = new Map();
  for (const c of lines) {
    const p = byTweet.get(c[2]) || {};
    const type = p.type || (p.evergreen ? 'B' : 'お知らせ');
    const g = groups.get(type) || { n: 0, imp: 0, link: 0, prof: 0, eng: 0 };
    g.n++; g.imp += +c[5] || 0; g.link += +c[11] || 0; g.prof += +c[12] || 0; g.eng += +c[13] || 0;
    groups.set(type, g);
  }
  const out = ['| 型 | 本数 | 表示回数（平均） | リンクのクリック（計） | プロフィールのクリック（計） | エンゲージメント（平均） | クリック1回あたりの費用 |', '|---|---|---|---|---|---|---|'];
  for (const [type, g] of groups) {
    const per = g.link ? `${(g.n * COST_URL / g.link).toFixed(2)}ドル` : '（クリックなし）';
    out.push(`| ${type} | ${g.n} | ${(g.imp / g.n).toFixed(1)} | ${g.link} | ${g.prof} | ${(g.eng / g.n).toFixed(1)} | ${per} |`);
  }
  return groups.size ? out.join('\n') : '（まだ数字がありません）';
}

function summary(md) {
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n\n');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--report')) {
    summary('## X の投稿の数字（型ごと）\n\n' + report(readJsonl(POSTED), fs.existsSync(METRICS) ? fs.readFileSync(METRICS, 'utf8') : ''));
    return;
  }
  const dry = args.includes('--dry-run');
  const mi = args.indexOf('--max');
  const max = mi >= 0 ? Math.max(1, parseInt(args[mi + 1], 10) || 1) : 1;
  const queue = readJsonl(QUEUE);
  const posted = readJsonl(POSTED);
  const today = todayJst();
  const seen = new Set();
  for (const p of posted) if (p.text) seen.add(p.text);
  let bad = 0;
  const ids = new Set();
  for (const q of queue) {
    const errs = validate(q, null);
    if (ids.has(q.id)) errs.push('id が重なっています');
    ids.add(q.id);
    if (errs.length) { bad++; console.error(`× ${q.id || '(idなし)'}：${errs.join(' / ')}`); }
  }
  if (bad) { console.error(`検査に通らない予定が ${bad} 件あります。投稿しません。`); process.exit(1); }
  const left = capLeft(posted, today);
  if (left < max) console.log(`上限（1日${DAY_CAP}本・月${MONTH_CAP}本）まで、あと ${left} 本`);
  const due = pickDue(queue, posted, today, Math.min(max, left));
  if (!due.length && left > 0) {
    const eg = pickEvergreen(readJsonl(EVERGREEN), posted, today);
    if (eg) { due.push(eg); console.log(`告知の予定がないので、陳情の項目を紹介します（${eg.id}）`); }
  }
  const ahead = queueAhead(queue, posted, today);
  if (ahead < 3) summary(`⚠ 明日からの告知の予定が ${ahead} 件です。機能を足したら site/data/state/sns-queue.jsonl に足してください（予定のない平日は、陳情の項目の紹介を出します）。`);
  console.log(`今日（日本時間）${today}／予定 ${queue.length} 件／投稿済み ${posted.length} 件／今回の対象 ${due.length} 件${dry ? '（dry-run：送りません）' : ''}`);
  const env = (k) => (process.env[k] || "").trim(); // 貼り付けで入った前後の空白・改行を除く
  const keys = { apiKey: env("X_API_KEY"), apiSecret: env("X_API_SECRET"), accessToken: env("X_ACCESS_TOKEN"), accessSecret: env("X_ACCESS_SECRET") };
  const noKeys = Object.values(keys).some((v) => !v);
  if (!dry && due.length && noKeys) { console.error('X_API_KEY・X_API_SECRET・X_ACCESS_TOKEN・X_ACCESS_SECRET が揃っていません。投稿しません。'); process.exit(1); }
  for (const item of due) {
    const errs = validate(item, seen);
    console.log(`--- ${item.id}（予定 ${item.scheduled}、重さ ${weightedLength(item.text)}/${MAX_WEIGHT}）\n${item.text}`);
    if (errs.length) { console.error(`× 送りません：${errs.join(' / ')}`); process.exit(1); }
    if (dry) continue;
    const data = await postTweet(item.text, keys);
    const rec = { id: item.id, text: item.text, posted_at: new Date().toISOString(), tweet_id: data.id, type: item.type || 'お知らせ' };
    if (item.evergreen) rec.evergreen = item.evergreen;
    fs.appendFileSync(POSTED, JSON.stringify(rec) + '\n');
    seen.add(item.text);
    console.log(`投稿しました：${data.id}`);
  }
  if (!dry && noKeys) return;
  await collectMetrics(readJsonl(POSTED), keys, dry);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { weightedLength, validate, pickDue, capLeft, oauthHeader, todayJst, readJsonl, metricsDue, metricsRow, METRICS_HEADER, MAX_WEIGHT, MONTH_CAP, RESERVE, EVERGREEN_VARIANTS, evergreenText, pickEvergreen, queueAhead, report };
