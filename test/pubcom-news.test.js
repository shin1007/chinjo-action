// 意見募集の案内ページがない自治体の、新着情報・お知らせ欄の読み取り（scripts/intake/pubcom-news.js）のテスト。ネットワークには出ない。実行：npm test
const { test } = require('node:test');
const assert = require('node:assert');
const news = require('../scripts/intake/pubcom-news.js');

const BASE = 'https://www.town.example.lg.jp/';

test('linksOf：同じサイトの中のリンクだけ、題名つきで取り出す', () => {
  const html = `<a href="/news/1.html">「子ども計画（案）」についてパブリックコメントを募集します</a>
    <a href="https://other.example.jp/x.html">ほかのサイト</a><a href="/doc/a.pdf">PDF</a><a href="news/index.html">新着情報一覧</a>`;
  const l = news.linksOf(html, BASE);
  assert.deepStrictEqual(l.map((x) => x.url), [`${BASE}news/1.html`, `${BASE}news/index.html`]);
  assert.ok(news.isNotice(l[0]));
  assert.ok(news.isNewsIndex(l[1]));
});

test('isNotice：結果の公表や予告は、募集のお知らせにしない', () => {
  assert.ok(news.isNotice({ title: '第3期子ども・子育て支援事業計画（素案）に対する意見募集' }));
  assert.ok(!news.isNotice({ title: 'パブリックコメントの結果を公表します' }));
  assert.ok(!news.isNotice({ title: 'パブリックコメントの実施予告' }));
  assert.ok(!news.isNotice({ title: 'パブリックコメント' }));
  assert.ok(news.isCategory({ title: 'パブリックコメント' }));
});

test('feedsOf・feedItems：RSS と Atom を読む', () => {
  const head = '<link rel="alternate" type="application/rss+xml" title="新着" href="/rss.xml"><link rel="stylesheet" href="/a.css">';
  assert.deepStrictEqual(news.feedsOf(head, BASE), [`${BASE}rss.xml`]);
  const rss = '<rss><channel><item><title><![CDATA[意見募集：町総合計画（案）]]></title><link>https://www.town.example.lg.jp/n/2.html</link></item></channel></rss>';
  assert.deepStrictEqual(news.feedItems(rss), [{ url: 'https://www.town.example.lg.jp/n/2.html', title: '意見募集：町総合計画（案）' }]);
  const atom = '<feed><entry><title>パブリックコメントを募集します</title><link rel="alternate" href="https://www.town.example.lg.jp/n/3.html"/></entry></feed>';
  assert.deepStrictEqual(news.feedItems(atom), [{ url: 'https://www.town.example.lg.jp/n/3.html', title: 'パブリックコメントを募集します' }]);
});
