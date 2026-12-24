// 人権関係団体・機関リスト（docs/調査/人権関係団体・機関リスト/）の見張り。実行：npm test
// 1. TSV の列・URL・「未確認（U-番号）」の書き方が決まりどおり。 2. 一覧.md が TSV から作り直した内容と同じ。
// 3. 「未確認（U-番号）」の番号が正本（一次資料に当たれていない資料.md）にある。
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { render, validate, parse, MD } = require('../scripts/tools/jinken-list.js');

test('一覧.tsv の書き方が決まりどおり', () => {
  assert.deepStrictEqual(validate(), []);
});

test('一覧.md は TSV から作り直した内容と同じ', () => {
  assert.ok(fs.readFileSync(MD, 'utf8') === render(), 'node scripts/tools/jinken-list.js で一覧.md を作り直す');
});

test('未確認の番号が正本にある', () => {
  const canon = fs.readFileSync(path.join(__dirname, '..', 'docs', '調査', '一次資料に当たれていない資料.md'), 'utf8');
  const ids = new Set(parse().rows.flatMap(r => Object.values(r).flatMap(v => [...v.matchAll(/未確認（(U-\d{3})）/g)].map(m => m[1]))));
  for (const id of ids) assert.ok(new RegExp(`\\[${id}\\]`).test(canon), `${id} が正本にない`);
});
