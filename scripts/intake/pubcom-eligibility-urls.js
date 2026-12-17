#!/usr/bin/env node
// 検索などで見つけた意見募集のページ（{ "都道府県/市区町村": [URL, …] }）を開き、「意見を出せる人」の原文を探す。pubcom-eligibility-check.js と同じ判定（条件が2種類以上、または「だれでも」）。
//   node scripts/intake/pubcom-eligibility-urls.js <urls.json> --out <result.json>
'use strict';
const fs = require('fs');
const E = require('./pubcom-eligibility-check.js');
const i = process.argv.indexOf('--out'); const OUT = i > 0 ? process.argv[i + 1] : '';
const urls = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const STOP = /提出方法|提出先|応募方法|意見の提出|募集期間|問い合わせ|閲覧|様式|資料|※|お寄せください|ご覧/;
const ANY = new RegExp([E.ASK.source, ...Object.values(E.CATS).map((r) => r.source)].join('|'));
const cut = (w) => { const o = Math.max(0, w.search(ANY)) + 12; const m = w.slice(o).search(STOP); let t = (m >= 0 ? w.slice(0, o + m) : w).trim(); if (t.length > 220) t = t.slice(0, 220).replace(/[^。）)」]*$/, '') || t.slice(0, 220); return t; };
const SC = ['住所', '勤務', '在学', '事業所', '利害', '納税'];
(async () => {
  const res = {};
  for (const [id, list] of Object.entries(urls)) {
    res[id] = { status: 'fail', tried: [] };
    for (const u of list) {
      const pg = await E.get(u); if (pg.err) { res[id].tried.push(`${u}（${pg.err}）`); continue; }
      let best = null, n = 0;
      for (const w of E.windows(pg.text)) { const q = cut(w); const c = E.cats(q); const k = c.filter((x) => SC.includes(x)).length + (c.includes('誰でも') ? 2 : 0); if (k > n) { best = q; n = k; } }
      if (n >= 2) { res[id] = { status: 'ok', url: pg.url, quote: best, quoteCats: E.cats(best) }; break; }
      res[id].tried.push(`${u}（原文なし）`);
    }
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  if (process.argv.includes('--publish')) E.publish(res, OUT.replace(/\.json$/, '-table.md')); // site/data/pubcom-eligibility.json に足し、原文の表を <result>-table.md に出す
  for (const [id, v] of Object.entries(res)) console.log(id, v.status, v.quote ? v.quote.slice(0, 90) : v.tried.join(' / ').slice(0, 150));
})();
