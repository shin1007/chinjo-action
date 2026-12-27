// トップの地域入力で、カードに出す文（site/js/top-region.js の chinjoLines・yoboLines）の言い分けが崩れていないか
const test = require('node:test');
const assert = require('node:assert');
const { chinjoLines, yoboLines } = require('../site/js/top-region.js');

test('機械で読み取っただけの値（auto）は出さない', () => {
  const d = { mail: ['review'], hand: ['review'], auto: ['mail', 'hand'] };
  assert.deepStrictEqual(chinjoLines(d, false), ['郵送・持参の扱いは、まだ調べていません。']);
});

test('郵送と持参が同じ扱いなら1行にまとめる', () => {
  assert.deepStrictEqual(chinjoLines({ mail: ['review'], hand: ['review'] }, false), ['郵送・持参で出せます。議会で話し合われます（審査）。']);
});

test('議長預かりは「話し合われない」が基本だと伝える', () => {
  const [t] = chinjoLines({ mail: ['chair_hold'], hand: ['chair_hold'] }, false);
  assert.match(t, /原則として議会では話し合われず/);
  assert.doesNotMatch(t, /議長が決めます/);
});

test('配付だけは「原則」と断る', () => {
  assert.match(chinjoLines({ mail: ['distribute'], hand: ['distribute'] }, false)[0], /原則として議員に配られるだけ/);
});

test('片方だけ欠けているときは、unk があっても「調べましたが」と言わない', () => {
  const lines = chinjoLines({ mail: ['accept'] }, true);
  assert.ok(lines.some((t) => t.startsWith('持参の扱いは、このサイトではまだ確かめられていません')));
  assert.ok(!lines.some((t) => t.includes('調べましたが')));
});

test('両方とも欠けているとき：unk なら「調べましたが確かめられず」、なければ「まだ調べていません」', () => {
  assert.match(chinjoLines(undefined, true)[0], /調べましたが/);
  assert.match(chinjoLines(undefined, false)[0], /まだ調べていません/);
});

test('要望：フォームだけ分かっているとき、回答の有無は「まだ確かめられていません」', () => {
  const lines = yoboLines({ form: ['accept', 'no'] }, true);
  assert.strictEqual(lines[0], 'フォームから出せます。');
  assert.ok(lines.some((t) => t.startsWith('回答の有無は、このサイトではまだ確かめられていません')));
  assert.ok(!lines.some((t) => t.includes('調べましたが')));
});

test('要望：回答ありは条件つきの言い方にする', () => {
  assert.ok(yoboLines({ form: ['accept'], reply: 'yes' }, false).some((t) => t.includes('条件は、各自治体の案内')));
});
