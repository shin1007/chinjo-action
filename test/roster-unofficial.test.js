// 公式ではない議員名簿（site/data/roster-unofficial.json）が、公式の名簿と混ざっていないことを確かめる
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'site', 'data');
const roster = JSON.parse(fs.readFileSync(path.join(DATA, 'roster.json'), 'utf8'));
const un = JSON.parse(fs.readFileSync(path.join(DATA, 'roster-unofficial.json'), 'utf8'));

test('非公式の名簿は、公式の名簿が見つかっていない議会にだけ入っている', () => {
  for (const [id, v] of Object.entries(un)) {
    assert.ok(id in roster, `${id} は roster.json にない`);
    assert.ok(!roster[id].url, `${id} は公式の名簿があるので、非公式には入れない`);
    assert.match(v.url, /^https?:\/\//, id);
    assert.ok(v.kind && v.checked_at && v.count >= 5, `${id} に種類・確認日・人数がない`);
    if (v.names) assert.strictEqual(v.names.length, v.count, `${id} の人数と名前の数が合わない`);
  }
});

test('/letter の画面は、非公式の名簿に「公式ではありません」と出している', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'site', 'js', 'letter-zip.js'), 'utf8');
  assert.ok(js.includes('公式ではありません') && js.includes('roster-unofficial.json'));
});
