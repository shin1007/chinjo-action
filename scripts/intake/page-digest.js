#!/usr/bin/env node
// 案内ページを開き、陳情の出し方に関わる文だけを抜き出して表示する（人が原文を読んで確かめるための下ごしらえ。値は書かない）。
//   node scripts/intake/page-digest.js <id|URL>...      例：node scripts/intake/page-digest.js 東京都/立川市
// 開くのは HTML のテキストだけ。PDF へのリンクは一覧に出すだけで開かない。
'use strict';
const fs = require('fs');
const path = require('path');
const { page } = require('../roster/roster-find-deep.js');
const KEY = /郵送|郵便|持参|窓口|メール|電子メール|E-?mail|FAX|ファクス|電子申請|フォーム|オンライン|住所|住民|市内|町内|村内|区内|在住|在勤|在学|市外|町外|村外|区外|県外|締切|締め切り|期限|提出期|定例会|議会運営委員会|氏名|公開|非公開|匿名|意見陳述|趣旨説明|説明|結果|通知|お知らせ|審査|付託|配付|配布|参考送付|取扱い|取り扱い/;
const rows = () => fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'data', 'intake', 'chinjo.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
(async () => {
  const all = rows();
  for (const a of process.argv.slice(2)) {
    const r = all.find((x) => x.id === a);
    const url = /^https?:/.test(a) ? a : r && r.page_url;
    console.log(`\n=== ${a} ${url || '(page_url なし)'}`);
    if (!url) continue;
    const todo = [url];
    for (let i = 0; i < todo.length && i < 3; i++) {
      const p = await page(todo[i]);
      if (!p) { console.log('開けない', todo[i]); continue; }
      console.log(i ? `--- 下のページ ${p.url}` : '', '題名:', p.title.slice(0, 80));
      const body = p.text.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
      const sents = body.split(/(?<=[。！])|(?=[■●◆※])/).map((x) => x.trim()).filter((x) => x.length >= 6 && x.length <= 240 && KEY.test(x));
      const seen = new Set();
      let n = 0;
      for (const x of sents) { if (seen.has(x)) continue; seen.add(x); console.log('-', x); if (++n >= 26) break; }
      const sub = p.links.filter((l) => /提出方法|出し方|提出の|手続|取扱|取り扱|陳情書|陳情について|請願・陳情の/.test(l.text) && l.text.length < 40 && !/一覧|結果|議案/.test(l.text));
      if (i === 0) for (const l of sub.slice(0, 2)) if (!todo.includes(l.href)) todo.push(l.href);
      if (sub.length) console.log('リンク:', sub.slice(0, 6).map((l) => `${l.text}→${l.href}`).join(' / '));
    }
  }
})();
