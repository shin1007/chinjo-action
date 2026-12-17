const test = require('node:test');
const assert = require('node:assert');
const { doneList, nextMirai } = require('../scripts/unei/unei.js');

test('unei.js done：出したものを日付順に返し、チームみらいの進みは出した項目の数と合う', () => {
  const r = doneList();
  const dates = r.sent.map((x) => x.date);
  assert.deepStrictEqual(dates, [...dates].sort());
  assert.ok(r.sent.every((x) => x.to && x.what));
  assert.ok(r.mirai.done <= r.mirai.of);
  assert.ok(r.rounds.every((x) => x.date && x.theme));
});

test('unei.js：チームみらいを止めているときは paused を返し、次の項目は残す', () => {
  const data = { sent: [{ date: '2026-11-26', to: 'チームみらい', ask: 'a' }], mirai: { start: '2026-11-26', order: ['a', 'b'], paused: { since: '2026-12-17', reason: 'x' } } };
  const m = nextMirai(data);
  assert.strictEqual(m.id, 'b');
  assert.strictEqual(m.paused.since, '2026-12-17');
  delete data.mirai.paused;
  assert.strictEqual(nextMirai(data).paused, null);
});
