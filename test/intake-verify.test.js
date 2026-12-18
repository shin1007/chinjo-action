'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { found } = require('../scripts/intake/intake-verify.js');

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
