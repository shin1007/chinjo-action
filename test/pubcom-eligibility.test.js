// /public-comment の「意見を出せる人」（site/data/pubcom-eligibility.json）の形のテスト。ネットワークには出ない。実行：npm test
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const E = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site/data/pubcom-eligibility.json'), 'utf8'));
const KINDS = ['住所', '勤務', '在学', '事業所', '利害', '納税'];

test('意見を出せる人：鍵は「都道府県/市区町村」、種類・出典・確かめた日がそろう', () => {
  assert.ok(Object.keys(E).length > 0);
  for (const [id, v] of Object.entries(E)) {
    assert.match(id, /^[^/]+[都道府県]\/[^/]+$/, `鍵の形：${id}`);
    assert.ok(v.k === 'open' || v.k === 'limited', `${id}：k`);
    assert.match(v.u, /^https?:\/\/[^\s]+$/, `${id}：出典の URL`);
    assert.match(v.d, /^\d{4}-\d{2}-\d{2}$/, `${id}：確かめた日`);
    assert.ok(Array.isArray(v.c) && v.c.every((k) => KINDS.includes(k)), `${id}：条件の種類`);
    if (v.k === 'limited') assert.ok(v.c.length > 0, `${id}：限るなら条件が1つ以上`);
  }
});
