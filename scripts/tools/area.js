#!/usr/bin/env node
// 都道府県ごとの「陳情・請願の出し方」の静的ページ（site/area/<都道府県>.html の47ページと、入口の site/area.html）を、
// 受け付け方のデータ（site/data/intake/chinjo.jsonl）から作る。検索で「〇〇県 陳情 出し方」と探す人が、JS なしで読めるようにするためのページ。
// 書くのは、データにある事実（郵送・持参・メール・電子申請の扱いと、議会の公式の案内ページ）だけ。分かっていないことは「未確認」と書く。
//   node scripts/tools/area.js         … 作り直して書き出す（intake を直したら実行する。`intake.js export` からも呼ばれる）
//   node scripts/tools/area.js --check … 書き出さずに、古ければ知らせる（npm test でも確かめる）
// 書き出したあと、共通の部品（ヘッダー・フッター・パンくず・構造化データ）は node scripts/tools/pages.js が付ける。
const fs = require('fs');
const path = require('path');
const { readJsonl } = require('../intake/jsonl.js');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const ORIGIN = 'https://chinjo-action.vercel.app';

// 都道府県のページの URL（/area/<slug>）
const SLUGS = {
  北海道: 'hokkaido', 青森県: 'aomori', 岩手県: 'iwate', 宮城県: 'miyagi', 秋田県: 'akita', 山形県: 'yamagata', 福島県: 'fukushima',
  茨城県: 'ibaraki', 栃木県: 'tochigi', 群馬県: 'gunma', 埼玉県: 'saitama', 千葉県: 'chiba', 東京都: 'tokyo', 神奈川県: 'kanagawa',
  新潟県: 'niigata', 富山県: 'toyama', 石川県: 'ishikawa', 福井県: 'fukui', 山梨県: 'yamanashi', 長野県: 'nagano', 岐阜県: 'gifu',
  静岡県: 'shizuoka', 愛知県: 'aichi', 三重県: 'mie', 滋賀県: 'shiga', 京都府: 'kyoto', 大阪府: 'osaka', 兵庫県: 'hyogo', 奈良県: 'nara',
  和歌山県: 'wakayama', 鳥取県: 'tottori', 島根県: 'shimane', 岡山県: 'okayama', 広島県: 'hiroshima', 山口県: 'yamaguchi',
  徳島県: 'tokushima', 香川県: 'kagawa', 愛媛県: 'ehime', 高知県: 'kochi', 福岡県: 'fukuoka', 佐賀県: 'saga', 長崎県: 'nagasaki',
  熊本県: 'kumamoto', 大分県: 'oita', 宮崎県: 'miyazaki', 鹿児島県: 'kagoshima', 沖縄県: 'okinawa',
};
const PREFS = Object.keys(SLUGS);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 受け付け方の値 → 読む人向けの言葉
const LABEL = {
  review: '受け付けて審査', accept: '受け付ける', distribute: '議員に配るだけ', as_request: '要望書として扱う',
  chair_hold: '議長預かり（審査なし）', chair_decides: '議長が決める', no: '受け付けない', unknown: '未確認',
};
const lab = (v) => LABEL[v] || LABEL.unknown;
// 住民と住民以外で同じなら1つ、違えば2行
const cell = (m) => {
  const r = lab(m.resident), n = lab(m.nonresident);
  return r === n ? r : `住民：${r}<br>住民以外：${n}`;
};
const same = (m) => lab(m.resident) === lab(m.nonresident);
// メール・電子申請：受け付けるものだけを書く。どちらも「受け付けない」なら、そう書く
function online(methods) {
  const parts = [['メール', methods.email], ['電子申請', methods.form]]
    .filter(([, m]) => ![LABEL.no, LABEL.unknown].includes(lab(m.resident)) || ![LABEL.no, LABEL.unknown].includes(lab(m.nonresident)))
    .map(([name, m]) => `${name}：${same(m) ? lab(m.resident) : `住民 ${lab(m.resident)}／住民以外 ${lab(m.nonresident)}`}`);
  if (parts.length) return parts.join('<br>');
  const allNo = [methods.email, methods.form].every((m) => lab(m.resident) === LABEL.no && lab(m.nonresident) === LABEL.no);
  return allNo ? '受け付けない' : '未確認';
}

const url = (u) => (/^https?:\/\//.test(u || '') ? u : '');
const link = (r) => {
  const u = url(r.page_url) || url(r.top_url);
  return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(r.to || r.name)}</a>` : esc(r.to || r.name);
};

const rowsOf = () => readJsonl(path.join(SITE, 'data', 'intake', 'chinjo.jsonl'));
const latest = (rows) => rows.flatMap((r) => (r.sources || []).map((s) => s.checked_at || '')).sort().pop() || '';

function counts(rows) {
  const mail = (r) => [r.methods.mail.resident, r.methods.mail.nonresident];
  const known = rows.filter((r) => mail(r).some((v) => v !== 'unknown'));
  const dist = rows.filter((r) => mail(r).includes('distribute'));
  const mailOk = rows.filter((r) => mail(r).some((v) => ['accept', 'review'].includes(v)));
  return { n: rows.length, known: known.length, dist: dist.length, mailOk: mailOk.length };
}

const HEAD = (title, desc, canon) => `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}${canon}">
<meta property="og:site_name" content="陳情アクション">
<meta property="og:title" content="${esc(title.split('｜')[0])}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${ORIGIN}${canon}">
<meta property="og:image" content="${ORIGIN}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="陳情アクションの案内図：議会・役所・議員に、声を届けよう。">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<header class="site-header">
  <div class="wrap header-inner">
    <details class="theme-menu"></details>
    <a href="/" class="logo">陳情アクション</a>
    <nav class="primary-nav" aria-label="主要メニュー"></nav>
  </div>
</header>

`;
const FOOT = `
<footer class="site-footer">
</footer>
</body>
</html>
`;

function prefPage(pref, rows) {
  const slug = SLUGS[pref];
  const c = counts(rows);
  const muni = rows.filter((r) => r.level !== 'pref').length;
  const title = `${pref}の陳情・請願の出し方｜郵送できる議会・住民以外の扱いの一覧｜陳情アクション`;
  const desc = `${pref}の議会（都道府県議会と${muni}の市区町村議会）への陳情・請願の出し方を、一覧にしました。郵送・持参・メール・電子申請の扱いと、各議会の公式案内へのリンクつき。分かっていないところは「未確認」と書いています。`;
  const sorted = [...rows].sort((a, b) => (a.level === 'pref' ? -1 : 0) - (b.level === 'pref' ? -1 : 0) || (b.population || 0) - (a.population || 0));
  const trs = sorted.map((r) => `      <tr><th scope="row">${link(r)}</th><td>${cell(r.methods.mail)}</td><td>${cell(r.methods.hand)}</td><td>${online(r.methods)}</td></tr>`).join('\n');
  const main = `<main id="main" class="wrap guide">
  <h1>${pref}の陳情・請願の出し方</h1>
  <p>${pref}の${rows.length}の議会（都道府県議会と市区町村議会）について、陳情・請願を出す方法の扱いを、議会の公式案内などで確かめた範囲でまとめました。共通の手順（切手・締切・書き方）は<a href="/dashikata">陳情・請願の出し方ガイド</a>にあります。</p>
  <div class="box">
    <p><b>この一覧の読み方：</b>${rows.length}議会のうち、郵送の扱いが分かっているのは${c.known}議会です。そのうち、郵送を受け付ける（審査されるか、配るだけかは別）と読み取れたのは${c.mailOk}議会、<b>郵送は議員に配るだけ</b>の議会は${c.dist}議会です。「未確認」は、公式案内に書いていないか、運営がまだ調べていないことです。出す前に、議会事務局のサイトか電話で確かめてください。</p>
  </div>
  <div class="table-scroll">
  <table class="compare">
    <thead><tr><th scope="col">議会（公式の案内へ）</th><th scope="col">郵送</th><th scope="col">持参</th><th scope="col">メール・電子申請</th></tr></thead>
    <tbody>
${trs}
    </tbody>
  </table>
  </div>
  <p class="hint-sm">並び順は、都道府県議会を先頭に、人口の多い市区町村の順です。「住民」はその自治体に住む人、「住民以外」は市外・県外の人です。データは公式サイトの案内と議会事務局の回答をもとにしており、扱いは変わることがあります。</p>
  <h2>次にすること</h2>
  <ul>
    <li><a href="/chinjo">陳情書をつくる</a>：テーマを選び、議会を選ぶと、この議会の扱いを見ながら文面と送付状を作れます。</li>
    <li><a href="/dashikata#mail">郵送が審査されない議会があるのはなぜ？</a></li>
    <li><a href="/area">ほかの都道府県の一覧</a></li>
  </ul>
</main>`;
  return { file: path.join(SITE, 'area', `${slug}.html`), html: HEAD(title, desc, `/area/${slug}`) + main + FOOT, day: latest(rows), path: `/area/${slug}` };
}

function indexPage(byPref) {
  const title = '都道府県ごとの陳情・請願の出し方（議会の一覧）｜陳情アクション';
  const desc = '全国47都道府県の議会（都道府県議会と市区町村議会）への、陳情・請願の出し方の一覧です。郵送・持参・メール・電子申請の扱いと、公式の案内へのリンクを、都道府県ごとに見られます。';
  const lis = PREFS.map((p) => `    <li><a href="/area/${SLUGS[p]}">${p}</a>（${(byPref[p] || []).length}議会）</li>`).join('\n');
  const main = `<main id="main" class="wrap guide">
  <h1>都道府県ごとの陳情・請願の出し方</h1>
  <p>住んでいる、または陳情を出したい都道府県を選ぶと、その中の議会ごとの出し方（郵送・持参・メール・電子申請）と、公式の案内へのリンクが一覧で見られます。共通の手順は<a href="/dashikata">陳情・請願の出し方ガイド</a>にあります。</p>
  <ul class="area-list">
${lis}
  </ul>
  <p><a class="btn btn-primary" href="/chinjo">陳情書をつくる</a></p>
</main>`;
  return { file: path.join(SITE, 'area.html'), html: HEAD(title, desc, '/area') + main + FOOT, day: '', path: '/area' };
}

function build() {
  const rows = rowsOf();
  const byPref = {};
  for (const r of rows) (byPref[r.pref] ||= []).push(r);
  return [indexPage(byPref), ...PREFS.filter((p) => byPref[p]).map((p) => prefPage(p, byPref[p]))];
}

// 本文（<main>…</main>。共通の部品の「現在地」は除く）・title・description だけを比べる
const pick = (h) => [(h.match(/<title>[^<]*<\/title>/) || [''])[0], (h.match(/<meta name="description" content="[^"]*">/) || [''])[0], ((h.match(/<main[\s\S]*<\/main>/) || [''])[0]).replace(/ *<p class="hero-crumb">.*<\/p>\n/, '')].join('\n');
const readOld = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null);

// 書き出す。共通の部品（ヘッダー・フッター・現在地・構造化データ）は pages.js が付けるので、ここでは本文だけ。
// すでに共通の部品が付いているファイルは、本文・title・description の部分だけ差し替える
function run() {
  fs.mkdirSync(path.join(SITE, 'area'), { recursive: true });
  let n = 0;
  for (const p of build()) {
    const old = readOld(p.file);
    if (old !== null && pick(old) === pick(p.html)) continue;
    const grab = (re) => p.html.match(re)[0];
    const html = old === null ? p.html : old
      .replace(/<main[\s\S]*<\/main>/, () => grab(/<main[\s\S]*<\/main>/))
      .replace(/<title>[^<]*<\/title>/, () => grab(/<title>[^<]*<\/title>/))
      .replace(/<meta name="description" content="[^"]*">/, () => grab(/<meta name="description" content="[^"]*">/))
      .replace(/<meta property="og:description" content="[^"]*">/, () => grab(/<meta property="og:description" content="[^"]*">/))
      .replace(/<meta property="og:title" content="[^"]*">/, () => grab(/<meta property="og:title" content="[^"]*">/));
    fs.writeFileSync(p.file, html);
    n++;
  }
  return n;
}

// 古いかどうか（書き出さずに比べる）
const stale = () => build().filter((p) => { const old = readOld(p.file); return old === null || pick(old) !== pick(p.html); }).map((p) => path.relative(ROOT, p.file));

if (require.main === module) {
  if (process.argv.includes('--check')) {
    const s = stale();
    s.forEach((f) => console.error(`受け付け方のデータと違います：${f}（node scripts/tools/area.js で作り直す）`));
    process.exitCode = s.length ? 1 : 0;
  } else {
    console.log(`${run()}ページを書き出しました。続けて node scripts/tools/pages.js を実行してください`);
  }
}

module.exports = { build, run, stale, SLUGS, PREFS, latest, rowsOf };
