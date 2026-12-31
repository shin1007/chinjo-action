// 離脱の計測：reach.js が送る列と許すイベント名が、schema.sql の reach_events と合っている。
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const sql = read('supabase/schema.sql');
const js = read('site/js/reach.js');

test('reach.js が送る列は、anon に渡した列（event・step）だけ', () => {
  const granted = sql.match(/grant insert \(([^)]*)\) on public\.reach_events to anon;/)[1].split(',').map((s) => s.trim());
  assert.deepStrictEqual(granted, ['event', 'step']);
  assert.match(js, /JSON\.stringify\(\{ event: `reach_\$\{flow\}`, step \}\)/);
});

test('reach_events：許すイベントは2つ・anon は読めない・Cookie は使わない', () => {
  assert.match(sql, /event text not null check \(event in \('reach_wizard', 'reach_letter'\)\)/);
  assert.match(sql, /revoke all on public\.reach_events from anon, authenticated;/);
  assert.ok(!/grant select[^;]*reach_/.test(sql));
  assert.ok(!/document\.cookie|localStorage|window\.va/.test(js));
  assert.match(js, /FLOWS = \['wizard', 'letter'\]/);
});
