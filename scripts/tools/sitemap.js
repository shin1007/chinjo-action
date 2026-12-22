#!/usr/bin/env node
// 検索エンジン向けのページの一覧（site/sitemap.xml）を、各ページの <link rel="canonical"> から作る。
//   node scripts/tools/sitemap.js         … 作り直して書き出す（ページを足した・消したら実行する）
//   node scripts/tools/sitemap.js --check … 書き出さずに、食い違いがあれば知らせる（npm test でも確かめる）
// canonical のないページ・noindex のページは載せない。転送だけの URL（vercel.json の redirects）はファイルがないので載らない。
// lastmod には、ページの中身を最後に確かめた日（templates/reviewed.json）を書く。ファイルを変えた日（Git の日付）は、共通の部品を直すたびに全ページでずれるので使わない。
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', '..', 'site');
const OUT = path.join(SITE, 'sitemap.xml');
const REVIEWED = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'templates', 'reviewed.json'), 'utf8'));
// 項目ページ（/<テーマ>/easy/<項目id>）の多くは、項目ごとの確かめた日を持たず、一括の日付（2026-11-20）のまま実際の更新と離れてしまった。
// 実際の更新日を項目ごとに取れる元がない（Git の日付は共通の部品を直すたびに全ページでずれる）ので、嘘の日付を出さず、この一括の日付のページは lastmod を付けない。
// 項目ごとに確かめ直して日付を直したページ（一括の日付でないもの）には、これまでどおり lastmod を付ける。
const BULK_DAY = '2026-11-20';
const SKIP_DIRS = new Set(['data', 'vendor', 'fonts', 'img', 'css', 'js']);

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : htmlFiles(path.join(dir, e.name));
    return e.name.endsWith('.html') ? [path.join(dir, e.name)] : [];
  });
}

function urls() {
  const list = [];
  for (const f of htmlFiles(SITE)) {
    const html = fs.readFileSync(f, 'utf8');
    if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
    const m = html.match(/<link rel="canonical" href="([^"]+)">/);
    if (m) list.push(m[1]);
  }
  // トップを先頭に、あとは URL の順（作るたびに同じ並びになるように）
  return [...new Set(list)].sort((a, b) => (a.split('/').length - b.split('/').length) || a.localeCompare(b));
}

function build() {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    urls().map((u) => {
    const pathname = new URL(u).pathname;
    const day = REVIEWED[pathname] === BULK_DAY ? '' : REVIEWED[pathname];
    return `  <url><loc>${esc(u)}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>\n`;
  }).join('')}</urlset>\n`;
}

if (require.main === module) {
  const xml = build();
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : ''; // Windows で取り出すと改行が CRLF になるので、そろえて比べる
    if (now !== xml) { console.error('site/sitemap.xml が古い。node scripts/tools/sitemap.js で作り直す'); process.exit(1); }
  } else {
    fs.writeFileSync(OUT, xml);
    console.log(`${urls().length}ページを site/sitemap.xml に書きました`);
  }
}

module.exports = { build, urls };
