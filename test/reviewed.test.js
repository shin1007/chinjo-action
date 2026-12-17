// ページの中身を最後に確かめた日（templates/reviewed.json）のテスト。実行：npm test
// 確かめ直したら、そのページの日付を直して node scripts/tools/pages.js と node scripts/tools/sitemap.js を実行する。
const { test } = require('node:test');
const assert = require('node:assert');
const { urls } = require('../scripts/tools/sitemap.js');
const { REVIEWED } = require('../scripts/tools/pages.js');

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 日本の時刻での今日

test('検索エンジンに載せるページには、どれも確かめた日がある', () => {
  const missing = urls().map((u) => new URL(u).pathname).filter((p) => !REVIEWED[p]);
  assert.deepStrictEqual(missing, [], 'templates/reviewed.json に、このページの確かめた日を足す');
});

test('確かめた日は、正しい日付で、今日より先ではない', () => {
  for (const [p, day] of Object.entries(REVIEWED)) {
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/, p);
    assert.ok(!Number.isNaN(Date.parse(day)), p);
    assert.ok(day <= today, `${p} の日付 ${day} が今日より先`);
  }
});

test('reviewed.json に、もうないページが残っていない', () => {
  const live = new Set(urls().map((u) => new URL(u).pathname));
  assert.deepStrictEqual(Object.keys(REVIEWED).filter((p) => !live.has(p)), []);
});
