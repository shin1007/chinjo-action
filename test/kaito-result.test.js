'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { answerPart, judge, toText } = require('../scripts/intake/kaito-result');

const page = (q, a) => toText(`<h1>市長への手紙</h1><h2>ご意見</h2><p>${q}</p><h2>市の回答</h2><p>${a}</p><h2>このページに関するお問い合わせ</h2><p>広報課</p>`);

test('回答の部分だけを読んで判定する', () => {
  // 質問の側に「設置しました」があっても、回答の側で判定する
  const t = page('公園にベンチを設置しましたが足りません。', 'ご意見ありがとうございます。ご指摘の公園には、令和7年4月にベンチを2基増設しました。');
  const a = answerPart(t);
  assert.ok(a && !a.includes('足りません'));
  assert.strictEqual(judge(a).result, 'reflected');
  assert.match(judge(a).quote, /増設しました/);
});

test('できない・検討する・参考にする', () => {
  assert.strictEqual(judge(answerPart(page('信号を', '現時点では設置の予定はありません。ご理解をお願いします。'))).result, 'not_reflected');
  assert.strictEqual(judge(answerPart(page('図書館を', '開館時間の延長については、今後検討してまいります。'))).result, 'considering');
  assert.strictEqual(judge(answerPart(page('広報を', '貴重なご意見として、今後の参考にさせていただきます。'))).result, 'noted');
  // 前からしていることは反映にしない
  assert.strictEqual(judge(answerPart(page('清掃を', '公園の清掃は、これまでも月に1回実施してまいりました。'))).result, null);
});

test('回答の部分のないページ（お知らせなど）は判定しない', () => {
  const t = toText('<h1>ケーブルテレビの番組を更新しました</h1><p>今月の番組表を掲載しました。</p>');
  assert.strictEqual(answerPart(t), null);
  assert.strictEqual(judge(answerPart(t)).result, null);
});

test('上のメニューの「回答」ではなく、意見の後ろの回答を読む', () => {
  const t = toText('<ul><li>回答</li></ul><h2>ご意見</h2><p>開設はそんなに難しいのですか。</p><h2>回答</h2><p>検討委員会の報告を踏まえ、方針を決めてまいります。</p>');
  assert.ok(!answerPart(t).includes('難しい'));
  const u = toText('<h2>ご意見</h2><p>表示がわかりにくい。</p><p>市の回答ご指摘を受け、案内の表示を修正しました。</p>');
  assert.strictEqual(judge(answerPart(u)).result, 'reflected');
});

test('長い文は判定のもとになった語のまわりを引く', () => {
  const long = 'あ'.repeat(200) + '案内板を交換しました。';
  assert.match(judge(answerPart(toText(`<h2>ご意見</h2><p>x</p><h2>回答</h2><p>${long}</p>`))).quote, /交換しました/);
});

test('お礼のあいさつだけ・回答の後ろの案内では判定しない', () => {
  assert.strictEqual(judge(answerPart(page('x', '貴重なご意見をいただき、ありがとうございます。'))).result, null);
  const t = page('x', '道路の改良は国の所管です。［この回答に対する意見募集］ご意見を送ることはできません。');
  assert.strictEqual(judge(answerPart(t)).result, null);
});
