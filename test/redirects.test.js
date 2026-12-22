'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const conf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));

test('末尾スラッシュ付きの URL は、スラッシュなしへ転送する（/docs/ と /ai/ は GitHub の README を返すので除く）', () => {
  const r = conf.redirects.find((x) => x.destination === '/$1');
  assert.ok(r, '末尾スラッシュの転送がない');
  const re = new RegExp(`^${r.source}$`);
  const go = (u) => (re.test(u) ? u.replace(re, r.destination) : null);
  assert.strictEqual(go('/kodomo/easy/'), '/kodomo/easy');
  assert.strictEqual(go('/about/'), '/about');
  for (const u of ['/', '/docs/', '/docs/提言/', '/ai/', '/ai/petitions.json', '/kodomo/easy']) assert.strictEqual(go(u), null, u);
  assert.ok(conf.rewrites.some((x) => x.source === '/docs/') && conf.rewrites.some((x) => x.source === '/ai/'));
});
