// サイト内検索（/search）の、ページの索引 site/data/site-search.json を作る。
//   node scripts/tools/site-search.js          … 作り直して書き出す（ページの題・見出しを直したら実行する）
//   node scripts/tools/site-search.js --check  … 書き出さずに、古ければ知らせる（npm test でも確かめる）
// 中身：各ページの <title>・meta description・見出し（h2・h3 と、その id）。canonical のないページ・noindex のページは載せない。
// 陳情の項目（js/search-index.js）・募集中のパブコメ（data/pubcom/open.json）・通った要望（data/kaito-search.json）は、/search が直接読む。
'use strict';
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '..', '..', 'site');
const OUT = path.join(SITE, 'data', 'site-search.json');
const SKIP = new Set(['/search', '/404']);
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
const text = (s) => unesc(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['data', 'vendor', 'fonts', 'img', 'js', 'css', 'themes'].includes(e.name)) files(p, out); } else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

function build() {
  const rows = [];
  for (const f of files(SITE).sort()) {
    const html = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    const canon = html.match(/<link rel="canonical" href="https:\/\/chinjo-action\.vercel\.app(\/[^"]*)">/);
    if (!canon || SKIP.has(canon[1]) || /<meta name="robots" content="[^"]*noindex/.test(html)) continue;
    const [t0, site = ''] = text((html.match(/<title>([^<]*)<\/title>/) || [, ''])[1]).split('｜');
    // テーマごとに同じ題のページ（宛名ラベル・出し方ガイドなど）があるので、テーマの名前を添える
    const theme = site.replace(/陳情アクション$/, '');
    const title = theme ? `${t0}（${theme}）` : t0;
    const desc = unesc((html.match(/<meta name="description" content="([^"]*)"/) || [, ''])[1]).trim();
    const main = (html.match(/<main[\s\S]*?<\/main>/) || [html])[0];
    const heads = [];
    for (const m of main.matchAll(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g)) {
      const t = text(m[3]);
      const id = (m[2].match(/\sid="([^"]+)"/) || [])[1] || '';
      if (t && !heads.some((h) => h[1] === t)) heads.push([id, t]);
    }
    rows.push([canon[1], title, desc, heads.slice(0, 30)]);
  }
  return `${JSON.stringify({ v: 1, rows })}\n`;
}

if (require.main === module) {
  const json = build();
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== json) { console.error('site/data/site-search.json が古い。node scripts/tools/site-search.js で作り直す'); process.exit(1); }
  } else {
    fs.writeFileSync(OUT, json);
    console.log(`${JSON.parse(json).rows.length}ページを site/data/site-search.json に書きました（${Math.round(json.length / 1024)}KB）`);
  }
}
module.exports = { build };
