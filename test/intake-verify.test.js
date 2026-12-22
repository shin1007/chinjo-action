'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { found, isRetryable, isCertError, isForbidden, pickBrowser, isBotCheck, htmlToPage } = require('../scripts/intake/intake-verify.js');

const page = { text: '陳情・請願の提出方法　議会事務局へ郵送してください。', title: '利島村議会｜トップページ', hrefs: 'https://example.jp/form', linkText: '議会だより', hasForm: false };

test('通常の一文：載っていれば一致、なければ不一致', () => {
  assert.strictEqual(found('議会事務局へ郵送してください', page), true);
  assert.strictEqual(found('議会事務局へ持参してください', page), false);
  // 「…」で省いた引用は、かたまりごとに全部載っていれば一致
  assert.strictEqual(found('陳情・請願の提出方法…郵送してください', page), true);
  assert.strictEqual(found('陳情・請願の提出方法…持参してください', page), false);
});

test('手で確認メモ：ページが取れていれば一致', () => {
  assert.strictEqual(found('運営者が議会の入口として連絡（手で確認）', page), true);
  assert.strictEqual(found('運営者が議会の入口として連絡（手で確認）', { text: '' }), true);
  // 形が違うものは一致にしない
  assert.strictEqual(found('運営者が議会の入口として連絡', { text: '' }), false);
});

test('短い引用：題名・本文にそのまま含まれれば一致、なければ不一致', () => {
  assert.strictEqual(found('利島村', page), true); // 題名にある
  assert.strictEqual(found('議会だより', page), true);
  assert.strictEqual(found('町議会', page), false);
  assert.strictEqual(found('町', { text: '町', title: '町' }), false); // 1文字は対象外
  // 古いキャッシュ（title なし）でも落ちない
  assert.strictEqual(found('利島村', { text: '利島村の議会' }), true);
  assert.strictEqual(found('町議会', { text: '利島村の議会' }), false);
});

test('空の引用・リンク：だけは不一致', () => {
  assert.strictEqual(found('', page), false);
  assert.strictEqual(found('リンク：', page), false);
  assert.strictEqual(found('リンク：　', page), false);
});

test('リンク：の形はリンクの文字・アドレスを引く', () => {
  assert.strictEqual(found('リンク：議会だより', page), true);
  assert.strictEqual(found('リンク：https://example.jp/form', page), true);
  assert.strictEqual(found('リンク：別のページ', page), false);
});

test('フォーム有無の機械判定', () => {
  assert.strictEqual(found('（このページに入力フォームがある）', { text: '', hasForm: true }), true);
  assert.strictEqual(found('（このページに入力フォームがある）', { text: '', hasForm: false }), false);
  assert.strictEqual(found('（フォームへのリンク：https://example.jp/form）', page), true);
  assert.strictEqual(found('（フォームへのリンク：https://example.jp/other）', page), false);
});

test('取り直す一時的なエラーの判定：502・503・429・時間切れ・接続の切れだけ', () => {
  for (const error of ['HTTP 502', 'HTTP 503', 'HTTP 429', 'AbortError', 'ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'fetch failed']) assert.strictEqual(isRetryable({ error }), true, error);
  for (const error of ['HTTP 404', 'HTTP 403', 'HTTP 500', 'PDF', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ENOTFOUND']) assert.strictEqual(isRetryable({ error }), false, error);
  assert.strictEqual(isRetryable({ text: 'ok' }), false);
  assert.strictEqual(isRetryable(null), false);
});

test('証明書エラーの判定：中間証明書の不足だけ', () => {
  assert.strictEqual(isCertError({ error: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }), true);
  assert.strictEqual(isCertError({ error: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' }), true);
  assert.strictEqual(isCertError({ error: 'CERT_HAS_EXPIRED' }), false);
  assert.strictEqual(isCertError({ error: 'HTTP 404' }), false);
  assert.strictEqual(isCertError({ text: 'ok' }), false);
});

test('403 判定：403 だけがブラウザでの取り直しの対象', () => {
  assert.strictEqual(isForbidden({ status: 403, error: 'HTTP 403' }), true);
  assert.strictEqual(isForbidden({ status: 404, error: 'HTTP 404' }), false);
  assert.strictEqual(isForbidden({ status: 0, error: 'fetch failed' }), false);
  assert.strictEqual(isForbidden(null), false);
});

test('ブラウザ候補：CHROME_PATH が先、なければ PATH の候補を順に', () => {
  // OS ごとの区切り（Windows は ; と \）に合わせて作る
  const path = require('node:path');
  const j = (...a) => path.join(...a);
  const has = (...list) => (f) => list.includes(f);
  const usr = path.resolve('/usr/bin');
  const PATH = [path.resolve('/a'), usr].join(path.delimiter);
  assert.strictEqual(pickBrowser({ CHROME_PATH: '/x/chrome', PATH: usr }, has('/x/chrome', j(usr, 'chromium'))), '/x/chrome');
  // CHROME_PATH が実在しなければ PATH の候補へ
  assert.strictEqual(pickBrowser({ CHROME_PATH: '/x/none', PATH }, has(j(usr, 'chromium'))), j(usr, 'chromium'));
  // 候補の順（google-chrome が chromium より先）
  assert.strictEqual(pickBrowser({ PATH: usr }, has(j(usr, 'chromium'), j(usr, 'google-chrome'))), j(usr, 'google-chrome'));
  assert.strictEqual(pickBrowser({ PATH: usr }, has()), null);
  assert.strictEqual(pickBrowser({}, has()), null);
});

test('botチェック画面らしいページは不可', () => {
  assert.strictEqual(isBotCheck(null), true);
  assert.strictEqual(isBotCheck({ title: '', text: '短い' }), true);
  assert.strictEqual(isBotCheck({ title: 'Just a moment...', text: 'x'.repeat(500) }), true);
  assert.strictEqual(isBotCheck({ title: '北秋田市', text: '陳情'.repeat(200) }), false);
});

test('htmlToPage：相対URLは元のURLを基準に解く', () => {
  const p = htmlToPage('<title>題</title><a href="/form/1">申請</a><form><input></form>本文', 'https://example.jp/a/b');
  assert.strictEqual(p.title, '題');
  assert.strictEqual(p.hrefs, 'https://example.jp/form/1');
  assert.strictEqual(p.linkText, '申請');
  assert.strictEqual(p.hasForm, true);
});
