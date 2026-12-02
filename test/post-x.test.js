const test = require('node:test');
const assert = require('node:assert');
const { weightedLength, validate, pickDue, capLeft, oauthHeader, todayJst } = require('../scripts/post-x.js');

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
  const { metricsDue, metricsRow, METRICS_HEADER } = require('../scripts/post-x.js');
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
  const { oauthHeader } = require('../scripts/post-x.js');
  const k = { apiKey: 'a', apiSecret: 'b', accessToken: 'c', accessSecret: 'd' };
  const a = oauthHeader('GET', 'https://api.x.com/2/tweets', k, 'n', '1', { ids: '1' });
  const b = oauthHeader('GET', 'https://api.x.com/2/tweets', k, 'n', '1', { ids: '2' });
  assert.notStrictEqual(a, b);
});
