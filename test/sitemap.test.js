// 検索エンジン向けの一覧（site/sitemap.xml・site/robots.txt）のテスト。実行：npm test
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { build, urls } = require('../scripts/tools/sitemap.js');

const SITE = path.join(__dirname, '..', 'site');

test('site/sitemap.xml が、各ページの canonical と食い違わない（ページを足した・消したら node scripts/tools/sitemap.js）', () => {
  assert.strictEqual(fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8').replace(/\r\n/g, '\n'), build());
});

test('sitemap の URL はすべて本番のドメインで、トップを含む', () => {
  const list = urls();
  assert.ok(list.includes('https://chinjo-action.vercel.app/'));
  for (const u of list) assert.match(u, /^https:\/\/chinjo-action\.vercel\.app\//);
});

test('robots.txt が sitemap を指し、ページを読むのを止めていない', () => {
  const r = fs.readFileSync(path.join(SITE, 'robots.txt'), 'utf8');
  assert.match(r, /^Sitemap: https:\/\/chinjo-action\.vercel\.app\/sitemap\.xml$/m);
  assert.doesNotMatch(r, /^Disallow: \/\s*$/m);
});
