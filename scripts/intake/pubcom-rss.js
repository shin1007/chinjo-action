// RSS がある自治体（site/data/pubcom-feeds.json）の意見募集の分類別 RSS を毎日読み、募集中の案件を台帳に足す（source: local-rss、#1104）。
// 読み方は api/local-public-comments.js と同じ（案件らしい題名だけ・締切が読めて今日以降のものだけ）。
// 自治体のサイトを開くのは、RSS 1本（と案件のページ）だけ。結果は site/data/pubcom/ に出す。
const api = require('../../api/local-public-comments.js');
const db = require('./pubcom-db.js');

const UA = { 'User-Agent': 'chinjo-action (public comment list)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1自治体の RSS から、台帳に足す案件を返す
async function readFeed(id, url, now) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: UA });
  if (!r.ok) throw new Error(`feed ${r.status}`);
  const items = await api.parse(await r.text(), Date.parse(`${now}T00:00:00+09:00`));
  return items.map((i) => ({ source: 'local-rss', ...db.fromOrgId(id), org_id: id, title: i.title, url: i.url, deadline: i.deadline }));
}

async function main() {
  const feeds = require('../../site/data/pubcom-feeds.json');
  const now = db.today();
  const ledger = db.load();
  let added = 0; let failed = 0;
  for (const [id, url] of Object.entries(feeds)) {
    if (id[0] === '_') continue;
    try {
      for (const it of await readFeed(id, url, now)) {
        const old = ledger.find((x) => x.id === db.makeId(it.url));
        if (old && old.source !== 'local-rss') { old.last_seen = now; continue; } // 週1回の調べなど、ほかの経路で入った案件は、そのまま
        if (!old) added++;
        db.upsert(ledger, it, now);
      }
    } catch (e) { failed++; console.error(`${id}: ${e.message}`); }
    await sleep(1000);
  }
  db.save(ledger);
  const out = db.exportAll(now);
  console.log(`RSS ${Object.keys(feeds).length - 1}本（失敗${failed}）、新しい案件${added}件、台帳${out.items.length}件・募集中${out.open.items.length}件`);
}

module.exports = { readFeed };
if (require.main === module) main();
