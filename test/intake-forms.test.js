'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { classify } = require('../scripts/intake/intake-forms.js');

// 陳情・要望の案内ページにあるフォームへのリンクの振り分け（2026-12-03 に form_url から forms に移したときの実例）
test('陳情：提出用・質問用・サイト共通の入口を分ける', () => {
  const c = (text, url, ok = false) => classify('chinjo', text, url, ok);
  assert.strictEqual(c('立川市議会 請願・陳情オンライン提出フォーム', 'https://logoform.jp/form/yY6d/458310'), 'submit');
  assert.strictEqual(c('市議会への請願・陳情・要望の提出（電子証明書を利用できない方）', 'https://apply.e-tumo.jp/x/offer/offerList_detail?tempSeq=1'), 'submit');
  assert.strictEqual(c('議会事務局へのお問い合わせフォームはこちら', 'https://example.jp/inquiry/form'), 'inquiry');
  // 原村・多治見市：サイト共通の入口は入れない
  assert.strictEqual(c('電子申請', 'https://logoform.jp/procedure/usSk/166'), null);
  assert.strictEqual(c('申請書・電子申請を検索', 'https://www.city.tajimi.lg.jp/shinsei_tetsuzuki_search.html'), null);
  assert.strictEqual(c('申請書ダウンロード', 'https://example.jp/shinsei/', true), null);
  // 「電子申請」だけでも、フォームで出せると分かっていて1つのフォームを指すなら提出用
  assert.strictEqual(c('ながの電子申請サービス', 'https://apply.e-tumo.jp/city-azumino-nagano-u/offer/offerList_detail?tempSeq=44153', true), 'submit');
  assert.strictEqual(c('ながの電子申請サービス', 'https://apply.e-tumo.jp/city-azumino-nagano-u/offer/offerList_detail?tempSeq=44153', false), null);
  // 関係のないフォーム
  assert.strictEqual(c('デマンドバス予約フォーム', 'https://logoform.jp/form/4dyM/874288', true), null);
  assert.strictEqual(c('罹災証明書の電子申請はコチラ', 'https://logoform.jp/form/5Rco/1218822', true), null);
});

test('要望：市長への手紙などは提出用、担当課の問い合わせは質問用', () => {
  const c = (text, url, ok = false) => classify('yobo', text, url, ok);
  assert.strictEqual(c('「市長への手紙」投稿フォームへ', 'https://example.jp/form/1'), 'submit');
  assert.strictEqual(c('入力フォームはこちらから', 'https://logoform.jp/form/JbYC/564983'), 'submit');
  assert.strictEqual(c('お問い合わせフォーム', 'https://logoform.jp/form/kR3j/1874300', true), 'inquiry');
  assert.strictEqual(c('「市長への手紙」以外のご意見・お問い合わせは「ご意見・お問い合わせフォーム」', 'https://example.jp/inquiry'), 'inquiry');
  assert.strictEqual(c('フォーム（総務防災・基地対策課）', 'https://logoform.jp/f/0qKPs', true), 'inquiry');
  assert.strictEqual(c('まちづくり・環境に関する申請書', 'https://example.jp/shinseisho/', true), null);
  assert.strictEqual(c('フォーム', 'https://www.google.com/forms/about/?utm_source=product', true), null);
});
