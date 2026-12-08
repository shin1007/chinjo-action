const test = require('node:test');
const assert = require('node:assert');
const { weightedLength, validate, pickDue, capLeft, oauthHeader, todayJst } = require('../scripts/sns/post-x.js');

test('文字数：日本語は2、英数字は1、URL は23', () => {
  assert.strictEqual(weightedLength('あいう'), 6);
  assert.strictEqual(weightedLength('abc'), 3);
  assert.strictEqual(weightedLength('見る https://chinjo-action.vercel.app/very/long/path?x=1'), 4 + 1 + 23);
  assert.strictEqual(weightedLength('https://a.example/' + 'x'.repeat(200)), 23);
});

test('検査：長すぎる文・@・日付の形・重なりを止める', () => {
  const ok = { id: 'a', text: '新しい項目を足しました', scheduled: '2026-12-01' };
  assert.deepStrictEqual(validate(ok, new Set()), []);
  assert.ok(validate({ ...ok, text: 'あ'.repeat(141) }, new Set()).some((e) => e.includes('長すぎ')));
  assert.ok(validate({ ...ok, text: '@someone 見てください' }, new Set()).some((e) => e.includes('@')));
  assert.ok(validate({ ...ok, scheduled: '12/1' }, new Set()).some((e) => e.includes('scheduled')));
  assert.ok(validate(ok, new Set([ok.text])).some((e) => e.includes('同じ文')));
  assert.ok(validate({ ...ok, text: 'a #1 #2 #3' }, new Set()).some((e) => e.includes('ハッシュタグ')));
});

test('対象：予定日が来ていて未投稿のものを、古い順に最大件数まで', () => {
  const q = [
    { id: 'c', text: 'c', scheduled: '2026-12-03' },
    { id: 'a', text: 'a', scheduled: '2026-12-01' },
    { id: 'b', text: 'b', scheduled: '2026-12-02' },
  ];
  assert.deepStrictEqual(pickDue(q, [], '2026-12-02', 5).map((x) => x.id), ['a', 'b']);
  assert.deepStrictEqual(pickDue(q, [{ id: 'a' }], '2026-12-02', 5).map((x) => x.id), ['b']);
  assert.deepStrictEqual(pickDue(q, [], '2026-12-03', 1).map((x) => x.id), ['a']);
});

test('日本時間の日付', () => {
  assert.strictEqual(todayJst(new Date('2026-12-01T16:00:00Z')), '2026-12-02');
});

test('OAuth の署名：同じ入力なら同じ、鍵が違えば違う', () => {
  const k = { apiKey: 'k', apiSecret: 's', accessToken: 't', accessSecret: 'ts' };
  const a = oauthHeader('POST', 'https://api.x.com/2/tweets', k, 'nonce', '1700000000');
  const b = oauthHeader('POST', 'https://api.x.com/2/tweets', k, 'nonce', '1700000000');
  const c = oauthHeader('POST', 'https://api.x.com/2/tweets', { ...k, accessSecret: 'x' }, 'nonce', '1700000000');
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.match(a, /^OAuth oauth_consumer_key="k", oauth_nonce="nonce", oauth_signature="[^"]+", oauth_signature_method="HMAC-SHA1"/);
});

test('上限：1日3本・月20本（日本時間）', () => {
  const at = (d, h) => ({ posted_at: new Date(Date.UTC(...d.split('-').map((x, i) => i === 1 ? x - 1 : +x), h)).toISOString() });
  assert.strictEqual(capLeft([], '2026-12-05'), 3);
  assert.strictEqual(capLeft([at('2026-12-05', 0), at('2026-12-05', 1)], '2026-12-05'), 1);
  assert.strictEqual(capLeft([at('2026-12-04', 16)], '2026-12-05'), 2); // UTC 16時は日本時間の翌日
  const month = Array.from({ length: 19 }, (_, i) => at(`2026-12-${String(i + 1).padStart(2, '0')}`, 0));
  assert.strictEqual(capLeft(month, '2026-12-25'), 1);
});

test('post-x：数字は20時間〜30日の、まだ記録のない投稿だけ取る', () => {
  const { metricsDue, metricsRow, METRICS_HEADER } = require('../scripts/sns/post-x.js');
  const now = new Date('2026-12-02T12:00:00Z');
  const posted = [
    { id: 'a', tweet_id: '1', posted_at: '2026-12-02T03:00:00Z' }, // 9時間：まだ
    { id: 'b', tweet_id: '2', posted_at: '2026-12-01T03:00:00Z' }, // 33時間：取る
    { id: 'c', tweet_id: '3', posted_at: '2026-11-30T03:00:00Z' }, // 記録済み
    { id: 'd', tweet_id: '4', posted_at: '2026-10-01T03:00:00Z' }, // 30日より前
  ];
  const csv = METRICS_HEADER + '\n2026-11-30T03:00:00Z,c,3,x,24,1,0,0,0,0,0,0,0,0\n';
  assert.deepStrictEqual(metricsDue(posted, csv, now).map((p) => p.id), ['b']);
  const row = metricsRow(posted[1], { public_metrics: { like_count: 2, impression_count: 9 }, non_public_metrics: { impression_count: 10, url_link_clicks: 3 } }, now);
  assert.strictEqual(row.split(',').length, METRICS_HEADER.split(',').length);
  assert.strictEqual(row.split(',')[5], '10');
});

test('post-x：GET の署名は問い合わせの引数で変わる', () => {
  const { oauthHeader } = require('../scripts/sns/post-x.js');
  const k = { apiKey: 'a', apiSecret: 'b', accessToken: 'c', accessSecret: 'd' };
  const a = oauthHeader('GET', 'https://api.x.com/2/tweets', k, 'n', '1', { ids: '1' });
  const b = oauthHeader('GET', 'https://api.x.com/2/tweets', k, 'n', '1', { ids: '2' });
  assert.notStrictEqual(a, b);
});

test('予定がない日の紹介：平日だけ・今日まだ出していない・月の上限のうち4本は告知に残す', () => {
  const { pickEvergreen, MONTH_CAP, RESERVE } = require('../scripts/sns/post-x.js');
  const pool = [
    { id: 'eg-dansei-l_a', theme: 'dansei', scope: 'local', title: 'あ', after: '', url: 'https://chinjo-action.vercel.app/dansei/easy/l_a' },
    { id: 'eg-kodomo-n_b', theme: 'kodomo', scope: 'national', title: 'い', after: 'よくなります。', url: 'https://chinjo-action.vercel.app/kodomo/easy/n_b' },
  ];
  // 2026-12-05 は土曜、12-07 は月曜
  assert.strictEqual(pickEvergreen(pool, [], '2026-12-05'), null);
  const a = pickEvergreen(pool, [], '2026-12-07');
  assert.strictEqual(a.id, 'eg-dansei-l_a#1');
  assert.strictEqual(a.type, 'B');
  assert.ok(a.text.includes('「あ」') && a.text.endsWith('#陳情'));
  // 1つ出したら次は別の項目、全部出したら2周目（書き出しが変わる）
  const p1 = [{ id: a.id, evergreen: 'eg-dansei-l_a', text: a.text, posted_at: '2026-12-06T23:00:00Z' }];
  assert.strictEqual(pickEvergreen(pool, p1, '2026-12-07'), null); // 今日はもう出した
  const b = pickEvergreen(pool, p1, '2026-12-08');
  assert.strictEqual(b.evergreen, 'eg-kodomo-n_b');
  const p2 = [...p1, { id: b.id, evergreen: b.evergreen, text: b.text, posted_at: '2026-12-07T23:00:00Z' }];
  const c = pickEvergreen(pool, p2, '2026-12-09');
  assert.strictEqual(c.id, 'eg-dansei-l_a#2');
  assert.notStrictEqual(c.text, a.text);
  // 月の上限まで RESERVE 本を残したら、紹介は止める
  const full = Array.from({ length: MONTH_CAP - RESERVE }, (_, i) => ({ id: 'x' + i, posted_at: `2026-12-01T0${i % 9}:00:00Z` }));
  assert.strictEqual(pickEvergreen(pool, full, '2026-12-10'), null);
});

test('紹介の元（sns-evergreen.jsonl）：easy のページと揃っていて、どの書き出しでも送れる', () => {
  const fs = require('fs');
  const path = require('path');
  const { evergreenText, validate, EVERGREEN_VARIANTS } = require('../scripts/sns/post-x.js');
  const { build } = require('../scripts/sns/sns-evergreen.js');
  const file = path.join(__dirname, '..', 'site', 'data', 'state', 'sns-evergreen.jsonl');
  const saved = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepStrictEqual(saved, build(), 'easy のページを足した・直したら node scripts/sns/sns-evergreen.js を動かす');
  for (const it of saved) {
    EVERGREEN_VARIANTS.forEach((_, c) => {
      assert.deepStrictEqual(validate({ id: it.id, text: evergreenText(it, c), scheduled: '2026-12-07' }, new Set()), [], it.id);
    });
  }
});

test('告知の予定の残り・型ごとのまとめ', () => {
  const { queueAhead, report, METRICS_HEADER } = require('../scripts/sns/post-x.js');
  const q = [{ id: 'a', scheduled: '2026-12-01' }, { id: 'b', scheduled: '2026-12-03' }, { id: 'c', scheduled: '2026-12-04' }];
  assert.strictEqual(queueAhead(q, [{ id: 'c' }], '2026-12-02'), 1);
  const posted = [{ tweet_id: '1' }, { tweet_id: '2', evergreen: 'eg-x', type: 'B' }];
  const csv = METRICS_HEADER + '\nt,a,1,t,24,10,0,0,0,0,0,1,0,2\nt,b,2,t,24,30,1,0,0,0,0,0,1,4\n';
  const md = report(posted, csv);
  assert.match(md, /\| お知らせ \| 1 \| 10\.0 \| 1 \| 0 \| 2\.0 \| 0\.20ドル \|/);
  assert.match(md, /\| B \| 1 \| 30\.0 \| 0 \| 1 \| 4\.0 \| （クリックなし） \|/);
});
