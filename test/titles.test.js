'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', 'site');
const rows = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['data', 'vendor', 'fonts', 'img', 'js', 'css', 'themes'].includes(e.name)) walk(p); continue; }
    if (!p.endsWith('.html')) continue;
    const m = fs.readFileSync(p, 'utf8').match(/<title>([^<]*)<\/title>/);
    if (m) rows.push([path.relative(SITE, p), m[1]]);
  }
};
walk(SITE);

test('<title> は60字まで（長い見出しは scripts/tools/easy.js の TITLE_SHORT で短くする）', () => {
  const long = rows.filter(([, t]) => [...t].length > 60).map(([f, t]) => `${f}（${[...t].length}字）`);
  assert.deepStrictEqual(long, []);
});
