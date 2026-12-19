// /public-comment が読む JS に、中身の指紋（?v=...）を付ける。
// JS は max-age=1時間 + stale-while-revalidate=7日 で配るので、HTML だけ新しく JS が古いままの組み合わせで開かれることがある
// （2026-12-20：HTML に新しい入力欄の id が無く、古い JS が途中で止まり、地域の入力欄・区分・分野のチェックボックスが出なかった）。
// JS を直したら、このスクリプトを実行する（npm test の test/pubcom-list.test.js が付け忘れを見つける）。
//   node scripts/tools/asset-version.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SITE = path.join(__dirname, '..', '..', 'site');
const PAGES = { 'public-comment.html': ['/js/my-place.js', '/js/public-comment-list.js'] };
const hash = (file) => crypto.createHash('sha1').update(fs.readFileSync(path.join(SITE, file))).digest('hex').slice(0, 8);

const apply = (page, html) => PAGES[page].reduce((h, src) => h.replace(
  new RegExp(`(src="${src.replace(/[./]/g, '\\$&')})(\\?v=[0-9a-f]+)?"`),
  `$1?v=${hash(src)}"`,
), html);

if (require.main === module) {
  for (const page of Object.keys(PAGES)) {
    const f = path.join(SITE, page);
    const before = fs.readFileSync(f, 'utf8');
    const after = apply(page, before);
    if (after !== before) { fs.writeFileSync(f, after); console.log(`更新: ${page}`); }
  }
}
module.exports = { PAGES, hash, apply };
