// 1. templates/ のページから、テーマごとのページ（kodomo/labels.html など）を作る。
//    テーマの間で名前と URL しか違わないページだけをここで作る。index.html・guide.html・refs.html は中身がテーマごとに違うので、直接直す。
// 2. 全ページに共通の部品（ヘッダーのテーマ切り替えメニュー、フッターの下の段のリンク）を、ここに書いた1つの形にそろえる。
//    部品を直すときは、このファイルの themeNav・FOOTER を直して実行する（HTML を1ページずつ直さない）。
// 3. フッターのいちばん下に「このページの内容を最後に確かめた日」を出す。日付は templates/reviewed.json に、ページの URL ごとに書く。
//    ページの文面・事実・数字・リンクを一次資料で確かめ直したら、その日付に直して実行する（ファイルを変えただけでは直さない）。
//   node scripts/tools/pages.js         … 作り直して書き出す
//   node scripts/tools/pages.js --check … 書き出さずに、templates/ と食い違うページがあれば知らせる（npm test でも確かめる）
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const THEMES = [
  // ogAlt：リンクカードの画像（themes/<id>/og-image.png、scripts/sns/og-images.py で作る）の大見出し
  // letter：かんたん作成のできあがりの画面に出す、議員への手紙（トップページにある）への案内
  { id: 'kodomo', label: '子どもを守る', site: '子どもを守る陳情アクション', ogAlt: '子どもが両方の親と関わり続けられる制度を、地方議会に。' },
  { id: 'dansei', label: '男女平等', site: '男女平等を求める陳情アクション', ogAlt: '性別にかかわらず相談先と避難先がある制度を、地方議会に。' },
  { id: 'nihonjin', label: '日本人を守る', site: '日本人を守る陳情アクション', ogAlt: '税と社会保障のルールの見直しを、地方議会に。' },
  { id: 'shiho', label: '司法への参加', site: '司法に国民の声を届ける陳情アクション', ogAlt: '司法に国民の声が届く仕組みを、地方議会から国に。' },
  { id: 'kenko', label: '国民の健康', ogAlt: '病気を防ぎ、早く見つける施策を、地方議会に。' },
  { id: 'sonota', label: 'その他の陳情', site: '税の公平と教育を守る陳情アクション', ogAlt: '税の公平と、公立の学校を守る施策を、地方議会に。' },
];
const PAGES = ['labels', 'make'];

// ヘッダーの左上に出す、テーマを切り替えるドロップダウン
// テーマのページの中では、そのテーマに印を付ける。テーマの外のページ（/about など）では「テーマを選ぶ」と出す
const themeNav = (current) => [
  '    <details class="theme-menu">',
  `      <summary>${(THEMES.find((t) => t.id === current) || { label: 'テーマを選ぶ' }).label}</summary>`,
  '      <nav class="theme-nav" aria-label="陳情のテーマ">',
  // テーマを選んだら、すぐ作成の画面へ（テーマの説明は作成画面の上の「説明」から）
  ...THEMES.map((t) => `        <a href="/${t.id}/make"${t.id === current ? ' aria-current="true"' : ''}>${t.label}</a>`),
  '      </nav>',
  '    </details>',
].join('\n');

// Windows で取り出すと改行が CRLF になるので、LF にそろえてから比べる
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function render(page, theme) {
  const src = read(path.join(ROOT, 'templates', `${page}.html`));
  return src.replace('{{themeNav}}', themeNav(theme.id))
    .replaceAll('{{id}}', theme.id)
    .replaceAll('{{site}}', theme.site ?? `${theme.label}を守る陳情アクション`)
    .replaceAll('{{label}}', theme.label)
    .replaceAll('{{ogAlt}}', theme.ogAlt)
    .replace('{{themeTop}}', () => read(path.join(ROOT, 'templates', 'parts', 'theme', `${theme.id}-top.html`)))
    .replace('{{themeBottom}}', () => read(path.join(ROOT, 'templates', 'parts', 'theme', `${theme.id}-bottom.html`)))
    .replace('{{letterLink}}', `          <li><b>議員に手紙を出す：</b>陳情書に書けない事情は、公開されない手紙で伝えます。紹介議員のお願いにもなります。<a href="/letter?theme=${theme.id}">議員への手紙をつくる</a></li>
`);
}

// フッターの下の段（全ページ共通）
// どのページにも同じリンクが出るように、困っていること・ご意見・しくみもこの段に入れる（ページごとの上の段は中身が違うため）
const FOOTER = '  <div class="wrap"><p class="small"><a href="/about">しくみと運営者</a>　<a href="/trouble">困っていること</a>　<a href="/feedback">ご意見・質問</a>　<a href="/public-comment">募集中のパブリックコメント</a>　<a href="/kaito">通った要望を探す</a>　<a href="/privacy">サイトの情報の扱い（外部送信・Cookie）</a>　<a href="https://x.com/chinjoaction" target="_blank" rel="noopener">X（更新のお知らせ）</a>　<a href="https://github.com/shin1007/chinjo-action" target="_blank" rel="noopener">ソースコード（GitHub）</a>　このサイトの改善の提案（Issue・プルリクエスト）を歓迎します</p></div>';

// テーマのページのヘッダーの右側（つくる・出し方・しくみ・支える）。いま開いているページに印を付ける
// 「しくみ・支える」はテーマの外のページ（トップ・/about など）と同じ。どのページからも行けるようにそろえる
const primaryNav = (themeId, page) => [
  '    <nav class="primary-nav" aria-label="主要メニュー">',
  `      <a href="/${themeId}/make"${page === 'make' ? ' aria-current="page"' : ''}>つくる</a>`,
  `      <a href="/${themeId}/guide"${page === 'guide' ? ' aria-current="page"' : ''}>出し方</a>`,
  '      <a href="/public-comment" title="パブリックコメント">パブコメ</a>',
  '      <a href="/about">しくみ</a>',
  '      <a href="/trouble#support">支える</a>',
  '    </nav>',
].join('\n');

// 共通の部品を、決まった形に置き換える（部品がないページはそのまま）
// 「出す前に知っておいてほしいこと」（トップと /about で同じものを出す）。templates/parts/before.html を直して実行する
// 中身を確かめた日（templates/reviewed.json）。canonical の URL で引き、載っていないページには出さない
const REVIEWED = JSON.parse(read(path.join(ROOT, 'templates', 'reviewed.json')));
const reviewedLine = (html) => {
  const m = html.match(/<link rel="canonical" href="https:\/\/chinjo-action\.vercel\.app(\/[^"]*)">/);
  const day = m && REVIEWED[m[1]];
  if (!day) return '';
  const [y, mo, d] = day.split('-').map(Number);
  return `  <div class="wrap"><p class="small page-reviewed">このページの内容を最後に確かめた日：<time datetime="${day}">${y}年${mo}月${d}日</time></p></div>\n`;
};
const BEFORE = () => read(path.join(ROOT, 'templates', 'parts', 'before.html')).trimEnd();
// /about では、同じ部品を「要点（太字の見出しだけ）＋トップへのリンク」に縮め、相談窓口の折りたたみはそのまま残す（ページが長くならないように）。
// 事実は足さず、before.html の「気をつけること」の太字の見出しを抜き出して並べる。トップ（/）は全文を出す
const BEFORE_SHORT = () => {
  const full = BEFORE();
  const warn = full.slice(full.indexOf('<div class="before-group before-warn">'), full.indexOf('</ul>'));
  const leads = [...warn.matchAll(/<li><b>([^<]*)<\/b>/g)].map((m) => m[1]);
  const consult = full.slice(full.indexOf('    <details class="consult">'), full.indexOf('<!-- /part:before -->')).trimEnd();
  return [
    '<!-- part:short-before（templates/parts/before.html から scripts/tools/pages.js で書き込む。ここを直接直さない。トップは全文、ここは要点だけ） -->',
    '    <h2 id="before-h">出す前に知っておいてほしいこと</h2>',
    '    <p>気をつけることの要点です。くわしい説明と、採択されたとき・不採択や「継続審査」になったときのことは、<a href="/#before-h">トップページの「出す前に知っておいてほしいこと」</a>にあります。</p>',
    '    <ul>',
    ...leads.map((t) => `      <li>${t}</li>`),
    '    </ul>',
    consult,
    '<!-- /part:short-before -->',
  ].join('\n');
};
function withParts(html, themeId, page) {
  const navRe = new RegExp(` {4}<nav(?: class="primary-nav" aria-label="主要メニュー")?>\\s*<a href="/${themeId}/make"[\\s\\S]*?</nav>`);
  return html
    .replace(/<!-- part:before（[\s\S]*?<!-- \/part:before -->/, () => BEFORE())
    .replace(/<!-- part:short-before[\s\S]*?<!-- \/part:short-before -->/, () => BEFORE_SHORT())
    .replace(/ {4}<details class="theme-menu">[\s\S]*?<\/details>/, () => themeNav(themeId))
    .replace(navRe, () => primaryNav(themeId, page))
    .replace(/^ *<div class="wrap"><p class="small">(?:<a [^>]*>[^<]*<\/a>　)*<a href="https:\/\/github\.com\/shin1007\/chinjo-action"[^\n]*<\/div>$/m, () => FOOTER)
    .replace(/(?: *<div class="wrap"><p class="small page-reviewed">[^\n]*\n)?<\/footer>/, (_, i, all) => `${reviewedLine(all)}</footer>`)
    // 本文へ移動（キーボード・読み上げで使う人が、毎回ヘッダーを通らずに済むように。Tab を押したときだけ見える）
    .replace(/(<body[^>]*>)\n(?:<a class="skip-link"[^\n]*\n)?/, (_, body) => `${body}\n${SKIP}\n`)
    .replace(/<main(?! id="main")([^>]*)>/, '<main id="main"$1>')
    // 閲覧数（Vercel Web Analytics。Cookie を使わず、同じドメインから読む。/privacy に書いている）
    .replace(/(?:<script defer src="\/_vercel\/insights\/script\.js"><\/script>\n)?<\/body>/, () => `${ANALYTICS}\n</body>`)
    // スマホのブラウザの上の帯の色を、ヘッダーと同じ色にする（明るい表示・暗い表示）
    .replace(/(<meta name="viewport"[^>]*>)\n(?:<meta name="theme-color"[^\n]*\n)*/, (_, vp) => `${vp}\n${THEME_COLOR}\n`);
}
const ANALYTICS = '<script defer src="/_vercel/insights/script.js"></script>';
const SKIP = '<a class="skip-link" href="#main">本文へ移動</a>';
const THEME_COLOR = [
  '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
  '<meta name="theme-color" content="#252b2f" media="(prefers-color-scheme: dark)">',
].join('\n');

const htmlFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(dir, e.name);
  if (e.isDirectory()) return ['data', 'vendor', 'fonts'].includes(e.name) ? [] : htmlFiles(f);
  return e.name.endsWith('.html') ? [f] : [];
});

function pages() {
  const made = THEMES.flatMap((t) => PAGES.map((p) => ({ file: path.join(SITE, t.id, `${p}.html`), html: withParts(render(p, t), t.id, p) })));
  const done = new Set(made.map((m) => m.file));
  const rest = htmlFiles(SITE).filter((f) => !done.has(f)).map((file) => {
    const [theme, name] = path.relative(SITE, file).split(path.sep);
    return { file, html: withParts(read(file), theme, (name || '').replace(/\.html$/, '')) };
  });
  return [...made, ...rest];
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const stale = pages().filter(({ file, html }) => !fs.existsSync(file) || read(file) !== html);
  if (check) {
    stale.forEach(({ file }) => console.error(`templates/ か共通の部品（ヘッダーのテーマ切り替え・フッターの下の段）と違います：${path.relative(ROOT, file)}`));
    process.exitCode = stale.length ? 1 : 0;
  } else {
    stale.forEach(({ file, html }) => fs.writeFileSync(file, html));
    console.log(`${stale.length}ページを書き出しました`);
  }
}

module.exports = { pages, withParts, REVIEWED };
