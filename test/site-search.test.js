'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { build } = require('../scripts/tools/site-search.js');

test('サイト内検索の索引（site/data/site-search.json）が、いまのページと合っている', () => {
  const now = fs.readFileSync(path.join(__dirname, '..', 'site', 'data', 'site-search.json'), 'utf8');
  assert.strictEqual(now, build(), 'node scripts/tools/site-search.js で作り直す');
});

test('サイト内検索：/search があり、ヘッダーの「さがす」からたどれる', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'search.html'), 'utf8');
  assert.match(html, /<input id="ss-q"/);
  assert.match(html, /<a href="\/search"[^>]*>さがす<\/a>/);
});
