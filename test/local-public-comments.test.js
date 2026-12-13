// 自治体の意見募集 RSS（api/local-public-comments.js）のテスト。ネットワークには出ない。
const { test, afterEach } = require('node:test');
const assert = require('node:assert');
const api = require('../api/local-public-comments.js');
const feeds = require('../site/data/pubcom-feeds.json');

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; api.resetCache(); });
const run = (req) => new Promise((resolve) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; resolve(this); } };
  api(req, res);
});
const rss = (...items) => `<rss><channel>${items.join('')}</channel></rss>`;
const it = (t, l, d = '') => `<item><title>${t}</title><link>${l}</link><description>${d}</description></item>`;

test('締切の読み取り：和暦・全角・年の省略・始めだけは読まない', () => {
  assert.strictEqual(api.findDeadline('意見公募期間：令和８年10月26日から令和８年11月26日まで'), '2026-11-26');
  assert.strictEqual(api.findDeadline('意見募集期間 令和8年11月13日（金曜日）から12月14日（月曜日）まで'), '2026-12-14');
  assert.strictEqual(api.findDeadline('募集期間 令和8年12月25日から令和9年1月5日まで'), '2027-01-05');
  assert.strictEqual(api.findDeadline('募集期間：12月1日から12月28日'), '');
  assert.strictEqual(api.findDeadline('令和8年12月1日に公表しました'), '');
});

test('ない自治体・設定にない id は 404（URL を利用者が決められない）', async () => {
  global.fetch = async () => { throw new Error('取りに行かないはず'); };
  for (const id of ['', 'x/y', '_README', '__proto__', 'constructor', 'https://example.com/a.rss']) {
    const res = await run({ method: 'GET', query: { id } });
    assert.strictEqual(res.code, 404, id);
  }
});

test('募集中（締切が今日以降）の案件だけを返し、結果の公表・広報は除く', async () => {
  const id = Object.keys(feeds).find((k) => k[0] !== '_');
  const future = '意見募集期間 令和8年11月13日から令和99年12月14日まで';
  global.fetch = async (url) => {
    if (url === feeds[id]) {
      return { ok: true, status: 200, text: async () => rss(
        it('パブリックコメント「A条例」', 'https://example.lg.jp/a/', future),
        it('パブリックコメント「B計画」', 'https://example.lg.jp/b/', '意見募集期間 令和7年1月1日から令和7年2月1日まで'),
        it('【結果公表】パブリックコメント「C」', 'https://example.lg.jp/c/', future),
        it('年末年始の業務について', 'https://example.lg.jp/d/', future),
        it('パブリックコメント「E」', 'javascript:alert(1)', future),
        it('パブリックコメント「F計画」（案）', 'https://example.lg.jp/f/', '説明だけ')) };
    }
    return { ok: true, status: 200, text: async () => '<p>意見募集期間 令和8年1月1日から令和99年1月31日まで</p>' };
  };
  const res = await run({ method: 'GET', query: { id } });
  assert.strictEqual(res.code, 200);
  assert.deepStrictEqual(res.body.items.map((i) => i.url), ['https://example.lg.jp/a/', 'https://example.lg.jp/f/']);
});

test('上流が落ちたら 502', async () => {
  const id = Object.keys(feeds).find((k) => k[0] !== '_');
  global.fetch = async () => ({ ok: false, status: 500, text: async () => '' });
  const res = await run({ method: 'GET', query: { id } });
  assert.strictEqual(res.code, 502);
});

test('週1回の差分の結果（pubcom-open.json）：形・自治体・URL が正しい', () => {
  const fs = require('fs'); const path = require('path');
  let open;
  try { open = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data/state/pubcom-open.json'), 'utf8')); } catch { return; }
  const yobo = new Map(fs.readFileSync(path.join(__dirname, '../site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).map((r) => [r.id, r]));
  for (const [id, list] of Object.entries(open.items)) {
    // 意見募集のページがない自治体も、新着のお知らせから拾った分（scripts/intake/pubcom-news.js）が入る
    assert.ok(yobo.has(id) && (yobo.get(id).pubcom_url || yobo.get(id).top_url), `${id} が意見募集のページか、トップページのわかる自治体でない`);
    assert.ok(!(id in feeds), `${id} は RSS で読む自治体`);
    for (const i of list) {
      assert.match(i.url, /^https?:\/\/[^\s]+$/);
      assert.match(i.deadline, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(i.title);
    }
  }
});

test('RSS がない自治体は、pubcom-open.json の案件を返す（今日以降の締切だけ）', async () => {
  const fs = require('fs'); const path = require('path');
  const file = path.join(__dirname, '../site/data/state/pubcom-open.json');
  const orig = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  try {
    fs.writeFileSync(file, JSON.stringify({ checked: '2026-12-01', items: { '東京都/足立区': [
      { title: 'A', url: 'https://example.lg.jp/a/', deadline: '2999-01-01' },
      { title: 'B', url: 'https://example.lg.jp/b/', deadline: '2000-01-01' },
      { title: 'C', url: 'javascript:alert(1)', deadline: '2999-01-01' }] } }));
    const res = await run({ method: 'GET', query: { id: '東京都/足立区' } });
    assert.strictEqual(res.code, 200);
    assert.strictEqual(res.body.via, 'weekly');
    assert.deepStrictEqual(res.body.items.map((i) => i.title), ['A']);
    assert.strictEqual(res.body.total, 1);
  } finally { if (orig === null) fs.unlinkSync(file); else fs.writeFileSync(file, orig); }
});

test('締切の読み取り：(2026年)・(2026) の併記、提出期間・実施期間', () => {
  assert.strictEqual(api.findDeadline('1.ご意見募集期間 令和8年(2026年)11月24日(火曜日)~令和8年(2026年)12月28日(月曜日)【必着】'), '2026-12-28');
  assert.strictEqual(api.findDeadline('意見募集期間 令和8(2026)年4月1日(水曜日)~令和8(2026)年4月30日(木曜日)'), '2026-04-30');
  assert.strictEqual(api.findDeadline('ご意見の提出期間 令和8年11月26日木曜日から令和8年12月8日火曜日までとします。'), '2026-12-08');
  assert.strictEqual(api.findDeadline('実施期間 令和8年(2026年)12月25日(金曜日)から令和9年(2027年)1月25日(月曜日)まで'), '2027-01-25');
});

test('募集中が5件を超える自治体は、items は5件で total に全件の数を返す', async () => {
  const fs = require('fs'); const path = require('path');
  const f = path.join(__dirname, '../site/data/state/pubcom-open.json');
  const orig = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  try {
    const many = Array.from({ length: 8 }, (_, n) => ({ title: `案件${n}`, url: `https://example.lg.jp/${n}`, deadline: '2999-01-01' }));
    fs.writeFileSync(f, JSON.stringify({ checked: '2026-12-13', items: { '大阪府/吹田市': many } }));
    const res = await run({ method: 'GET', query: { id: '大阪府/吹田市' } });
    assert.strictEqual(res.body.items.length, 5);
    assert.strictEqual(res.body.total, 8);
  } finally { if (orig === null) fs.unlinkSync(f); else fs.writeFileSync(f, orig); }
});
