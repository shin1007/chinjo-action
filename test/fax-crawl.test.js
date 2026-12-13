'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { faxNumbers, gikaiFax } = require('../scripts/data/fax-crawl.js');

test('FAX の番号を拾い、電話番号は拾わない', () => {
  const t = '電話：0123-45-6789 FAX：0123-45-6790 ファクス（０１２３）４５－６７９１';
  assert.deepStrictEqual(faxNumbers(t).map((x) => x.n), ['0123-45-6790', '0123-45-6791']);
});

test('議会事務局の近くの FAX を選ぶ', () => {
  const t = '市役所 FAX 0123-11-1111 ……… 議会事務局 電話 0123-22-2222 FAX 0123-22-3333';
  assert.strictEqual(gikaiFax(t), '0123-22-3333');
});
