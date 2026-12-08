#!/usr/bin/env node
// 受け付け方のDB（site/data/intake/*.jsonl）のフォーム（forms）の振り分け。
// 1つの議会・自治体に、陳情・要望そのものを出せるフォームと、事務局への質問用のフォームが両方あることがあるので、
// forms は [{ url, kind, label }] の一覧にする。kind は
//   submit  … 陳情（chinjo）・要望（yobo）そのものを出せるフォーム。作成画面と提出の対象（unei.js）はこれだけ使う
//   inquiry … 議会事務局・担当課への質問用。郵送の扱いなどを聞くときに運営側だけで使う
// サイト共通の入口（電子申請の総合ページ・申請書ダウンロード・手続きの検索など）や、関係のないフォーム（移住相談・予約など）は入れない。
// 並びは、議会・自治体の専用のフォーム → 汎用の電子申請の順（先頭の submit を使う）。
//   node scripts/intake/intake-forms.js            … 今の form_url を forms に移したときの振り分けを数えるだけ（書かない）
//   node scripts/intake/intake-forms.js --apply    … form_url を forms に移す（1回だけの移し替え。2026-12-03 に済み）
'use strict';
const fs = require('fs');
const path = require('path');

// 関係のないフォーム
const JUNK = /移住|デマンドバス|予約|罹災|ふるさと納税|道路|公園|河川|助成|ご感想|警察|文化課|事業者用|申し?込み?(フォーム|手続)/;
// 関係のないページの URL
const JUNK_URL = /google\.com\/forms\/about/;
// 申請書・手続きの一覧のページだとはっきり分かるリンクの文字
const LIST = /申請書|ダウンロード|検索|さがす|一覧|手続|ナビ|ガイド|総合|ポータル/;
// 質問用
const INQ = /問い?合わ?せ|問合せ/;
// 陳情を出すフォームだと分かる言葉
const CHINJO = /陳情|請願|提出/;
// 要望・意見を出すフォームだと分かる言葉
const YOBO = /意見|要望|提言|提案|声|手紙|目安箱|広聴|投稿|メッセージ|ポスト|はがき|[市町村区]長|知事|県政|まちづくり/;
// サイト共通の入口らしいリンクの文字
const PORTAL = /申請書|様式|ダウンロード|申請・|手続|検索|さがす|一覧|総合|ポータル|ナビ|ガイド|電子 ?申請|オンライン ?(申請|サービス)|^(各種|届出)|^申請$|トップ/;
// 1つの様式・フォームを指す URL（サイト共通の入口ではない）
const SPECIFIC_URL = /logoform\.jp\/form\/|tempSeq=|offerList_detail|graffer\.jp\/.*(door|procedure)|myna\.go\.jp|smart-apply|\/forms?\/[^/?#]+|form_?id=|formId=|[?&]id=|enquete|questionnaire|mailform|formmail|inquiry|contact|toiawase|form\.run|docs\.google\.com\/forms|forms\.office|kintoneapp/i;
const OK = ['accept', 'review', 'distribute'];

// kind: 'chinjo' | 'yobo'。text はリンクの文字（または根拠の一文）、formOk はその議会・自治体でフォームで出せると分かっているか
function classify(kind, text, url, formOk) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const specific = SPECIFIC_URL.test(url || '');
  if (JUNK.test(t) || JUNK_URL.test(url || '')) return null;
  if (kind === 'chinjo') {
    if (INQ.test(t)) return 'inquiry';
    if (CHINJO.test(t)) return 'submit';
    if (/メール|フォーム/.test(t) && !PORTAL.test(t)) return 'inquiry';
  } else {
    if (INQ.test(t) && (!/意見|提案|要望|声|手紙/.test(t) || /以外/.test(t))) return 'inquiry';
    if (LIST.test(t) && !YOBO.test(t.replace(/まちづくり/g, ''))) return null;
    if (YOBO.test(t) && !/申請書/.test(t)) return 'submit';
    if (/課）?$/.test(t)) return 'inquiry';
    // 要望の案内ページ（市長への手紙など）の「入力フォーム」「送信フォーム」は、その要望を出すフォーム
    if (/フォーム|入力画面/.test(t) && !PORTAL.test(t) && specific) return 'submit';
  }
  if (LIST.test(t)) return null;
  // 「電子申請」「こちら」などだけでは何のフォームか分からない。フォームで出せると案内ページで分かっていて、
  // リンクの先が1つのフォームのときだけ、提出用とみなす
  return formOk && specific ? 'submit' : null;
}

const labelOf = (quote) => String(quote || '').replace(/^リンク：/, '').replace(/\s+/g, ' ').trim().slice(0, 80);

// 1行の form_url を forms に移す。戻り値は振り分け（submit / inquiry / null）
function migrateRow(kind, r) {
  if (!r.form_url) return undefined;
  const src = (r.sources || []).find((s) => s.fields.includes('form_url'));
  const m = r.methods && r.methods.form;
  const formOk = !!m && (OK.includes(m.resident) || OK.includes(m.nonresident));
  const quote = src ? src.quote : '';
  // 根拠のない form_url は、人が入れたもの（電話・利用者の情報）なので提出用のままにする
  const k = src ? classify(kind, labelOf(quote), r.form_url, formOk) : 'submit';
  if (k) {
    const f = { url: r.form_url, kind: k };
    const label = /^リンク：/.test(quote) ? labelOf(quote) : '';
    if (label && !/^(こちら|ここ|（)/.test(label)) f.label = label;
    r.forms = [f];
  }
  if (src) {
    src.fields = src.fields.map((x) => (x === 'form_url' ? 'forms' : x));
    // 外したリンクの根拠は、何を外したか分かるように残す（fields から forms を抜く）
    if (!k) src.fields = src.fields.filter((x) => x !== 'forms');
  }
  delete r.form_url;
  return k;
}

// 先頭の提出用フォームの URL（なければ ''）
const submitUrl = (r) => ((r.forms || []).find((f) => f.kind === 'submit') || {}).url || '';

// 1つの様式・フォームを指す URL か（サイト共通の入口ではないか）
const isSpecific = (url) => SPECIFIC_URL.test(url || '');

module.exports = { classify, migrateRow, submitUrl, isSpecific };

if (require.main === module) {
  const DIR = path.join(__dirname, '..', '..', 'site', 'data', 'intake');
  const apply = process.argv.includes('--apply');
  for (const kind of ['chinjo', 'yobo']) {
    const file = path.join(DIR, kind + '.jsonl');
    const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
    const count = {};
    const out = lines.map((l) => {
      const r = JSON.parse(l);
      const k = migrateRow(kind, r);
      if (k !== undefined) count[k] = (count[k] || 0) + 1;
      return JSON.stringify(r);
    });
    console.log(kind, count);
    if (apply) fs.writeFileSync(file, out.join('\n') + '\n');
  }
}
