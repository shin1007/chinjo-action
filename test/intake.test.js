'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { checkKind, exportText, EXPORT_FILE, coverageText, COVERAGE_FILE } = require('../scripts/intake/intake.js');

for (const kind of ['chinjo', 'yobo']) {
  test(`intake/${kind}.jsonl の形が正しい`, () => {
    const { rows, errs } = checkKind(kind);
    assert.ok(rows.length > 1700, `${kind} の件数が少ない: ${rows.length}`);
    assert.deepStrictEqual(errs.slice(0, 20), []);
  });
}

// Windows で core.autocrlf=true だと、取り出したファイルが CRLF になる。改行の違いは比べない
const lf = (t) => t.replace(/\r\n/g, '\n');

test('site/data/intake.js が jsonl から書き出し直してある（node scripts/intake/intake.js export）', () => {
  assert.strictEqual(lf(fs.readFileSync(EXPORT_FILE, 'utf8')), exportText());
});

test('site/data/coverage.json が intake/*.jsonl から書き出し済み（node scripts/intake/intake.js coverage）', () => {
  assert.strictEqual(lf(fs.readFileSync(COVERAGE_FILE, 'utf8')), coverageText());
});

test('電話で聞く議会の一覧に、DBで郵送の扱いが決まった議会が残っていない（node scripts/intake/phone-list.js）', () => {
  const { removed } = require('../scripts/intake/phone-list.js').plan();
  assert.deepStrictEqual(removed.slice(0, 20), []);
});

test('電話で聞く議会の一覧と DB の件数が合う（郵送の扱いが unknown の議会 = 一覧の議会。差は東京都/利島村など一覧に載っていない議会だけ）', () => {
  const unknown = fs.readFileSync(require('path').join(__dirname, '../site/data/intake/chinjo.jsonl'), 'utf8').split('\n').filter(Boolean)
    .map((l) => JSON.parse(l)).filter((r) => r.methods.mail.resident === 'unknown').length;
  const listed = require('../scripts/intake/phone-list.js').plan().left;
  assert.ok(unknown - listed >= 0 && unknown - listed <= 3, `DB ${unknown} と一覧 ${listed} の差が大きい`);
});

test('受け付け方のDBの全部の行に人口がある（総務省の表と表記が違う「ヶ・ケ」「恵・惠」などの表記は総務省の表に合わせ、 municipality-populations.json に入れる）', () => {
  for (const kind of ['chinjo', 'yobo']) {
    const missing = fs.readFileSync(require('path').join(__dirname, `../site/data/intake/${kind}.jsonl`), 'utf8').split('\n').filter(Boolean)
      .map((l) => JSON.parse(l)).filter((r) => !r.population).map((r) => r.id);
    assert.deepStrictEqual(missing, [], kind);
  }
});
