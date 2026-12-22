// 1. templates/ のページから、テーマごとのページ（kodomo/labels.html など）を作る。
//    テーマの間で名前と URL しか違わないページだけをここで作る。index.html・guide.html・refs.html は中身がテーマごとに違うので、直接直す。
// 2. 全ページに共通の部品（ヘッダーのテーマ切り替えと5項目のメニュー、現在地のパンくず、フッター）を、ここに書いた1つの形にそろえる。
//    部品を直すときは、このファイルの themeNav・primaryNav・crumb・footer を直して実行する（HTML を1ページずつ直さない）。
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

// フッター（全ページ共通・1種類）：注記・出典（ページごとに違えばそのまま残す）・リンクの並び・確かめた日
const DISCLAIMER = '本サイトは、運営者個人が運営する（団体ではありません）、市民による政策提言のための情報提供サイトです。「全国陳情アクション」など、名前の近い団体・アカウントとは関係ありません。法的助言を行うものではありません。';
const FOOTER_LINKS = [
  ['/about', 'しくみと運営者'], ['/trouble', '困っていること'], ['/trouble#support', 'このサイトを支える'], ['/feedback', 'ご意見・質問'],
  ['/public-comment', '募集中のパブリックコメント'], ['/kaito', '通った要望を探す'], ['/privacy', 'サイトの情報の扱い（外部送信・Cookie）'],
  ['https://x.com/chinjoaction', 'X（更新のお知らせ）', true], ['https://github.com/shin1007/chinjo-action', 'ソースコード（GitHub）', true],
];
const footer = (credit, reviewed) => [
  '<footer class="site-footer">',
  `  <div class="wrap"><p class="small">${DISCLAIMER}</p>${credit ? `\n    ${credit}` : ''}</div>`,
  `  <div class="wrap"><nav class="footer-links" aria-label="サイトの案内">${FOOTER_LINKS.map(([h, t, ext]) => `<a href="${h}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`).join('')}</nav>`,
  '    <p class="small">このサイトの改善の提案（Issue・プルリクエスト）を歓迎します</p></div>',
  reviewed.trimEnd(),
  '</footer>',
].filter(Boolean).join('\n');

// ヘッダーの右側のメニュー（つくる・出し方・パブコメ・しくみ・支える）。全ページ5項目で、移動しても増減しない
// テーマの外のページ（トップ・/about など）では、つくる＝トップのテーマ一覧、出し方＝出し方ガイド（どのテーマのものも共通の内容が中心）
// いま開いているページが属する項目に aria-current を付ける（そのページ自体なら "page"、同じ分類の別ページなら "true"）
const NAV_OF = { make: 'make', labels: 'make', easy: 'make', refs: 'make', world: 'make', guide: 'guide' };
const NAV_OF_TOP = { letter: 'make', omakase: 'make', kakunin: 'guide', 'public-comment': 'pubcom', kaito: 'pubcom', about: 'about', privacy: 'about', horitsu: 'about', unei: 'about', feedback: 'about', trouble: 'support', coverage: 'support', 'trouble-sources': 'support', ouen: 'support' };
const primaryNav = (info) => {
  const t = info.theme ? info.theme.id : 'kodomo';
  const items = [
    ['make', info.theme ? `/${t}/make` : '/#themes', 'つくる'],
    ['guide', `/${t}/guide`, '出し方'],
    ['pubcom', '/public-comment', 'パブコメ', ' title="パブリックコメント"'],
    ['about', '/about', 'しくみ'],
    ['support', '/trouble#support', '支える'],
  ];
  return [
    '    <nav class="primary-nav" aria-label="主要メニュー">',
    ...items.map(([key, href, text, attr = '']) => {
      const cur = info.nav === key ? (href.replace(/#.*/, '') === info.path || (key === 'support' && info.path === '/trouble') ? ' aria-current="page"' : ' aria-current="true"') : '';
      return `      <a href="${href}"${attr}${cur}>${text}</a>`;
    }),
    '    </nav>',
  ].join('\n');
};

// ページの種類（canonical の URL から決める）。テーマのページは /<テーマ>/<ページ>、項目のページは /<テーマ>/easy/<項目>
const TOP_TITLES = {
  about: 'しくみと運営者', coverage: '人口カバー率', kaito: '通った要望を探す', kakunin: '議会への出し方を確かめる', letter: '議員への手紙',
  'public-comment': 'いま募集中のパブリックコメント', feedback: 'ご意見・質問', horitsu: '法律相談・代筆をしない理由', omakase: 'おまかせ郵送',
  ouen: '応援について', privacy: 'サイトの情報の扱い', trouble: '困っていること', 'trouble-sources': '一次資料が見つからないこと', unei: '運営が出したもの・出す予定',
  404: 'ページが見つかりません',
};
const THEME_TITLES = { make: '陳情書をつくる', labels: '郵送用の宛名ラベル', guide: '出し方ガイド', refs: '関連資料', easy: '陳情の内容のあらまし', world: '国際比較のデータ' };
function pageInfo(html) {
  const m = html.match(/<link rel="canonical" href="https:\/\/chinjo-action\.vercel\.app(\/[^"]*)">/);
  const path_ = m ? m[1] : (html.includes('page-404') ? '/404' : '');
  const segs = path_.split('/').filter(Boolean);
  const theme = THEMES.find((t) => t.id === segs[0]);
  const name = theme ? segs[1] : segs[0];
  const item = theme && segs[1] === 'easy' && segs[2];
  return { path: path_, theme, name, item, nav: theme ? NAV_OF[name] : NAV_OF_TOP[name] };
}

// 現在地（パンくず）。全ページこの1つの形（トップページ自体は除く）。項目のページは最後が「陳情の内容のあらまし（一覧）」へのリンク
function crumb(info) {
  const a = (h, t) => `<a href="${h}">${t}</a>`;
  const trail = [a('/', '陳情アクション')];
  if (info.theme) {
    trail.push(`<span>${info.theme.label}</span>`);
    if (info.item) trail.push(a(`/${info.theme.id}/easy`, '陳情の内容のあらまし（一覧）'));
    else trail.push(`<b aria-current="page">${THEME_TITLES[info.name]}</b>`);
  } else {
    if (info.name === 'coverage' || info.name === 'trouble-sources') trail.push(a('/trouble', info.name === 'coverage' ? '運営が困っていること' : '困っていること'));
    trail.push(`<b aria-current="page">${TOP_TITLES[info.name]}</b>`);
  }
  return `<p class="hero-crumb">${trail.join('<span class="sep" aria-hidden="true">＞</span>')}</p>`;
}
const hasCrumb = (info) => info.path !== '/' && Boolean(info.theme ? (info.item || THEME_TITLES[info.name]) : TOP_TITLES[info.name]);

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
function withParts(html) {
  const info = pageInfo(html);
  return html
    .replace(/<!-- part:before（[\s\S]*?<!-- \/part:before -->/, () => BEFORE())
    .replace(/<!-- part:short-before[\s\S]*?<!-- \/part:short-before -->/, () => BEFORE_SHORT())
    .replace(/ {4}<details class="theme-menu">[\s\S]*?<\/details>/, () => themeNav(info.theme ? info.theme.id : undefined))
    .replace(/ {4}<nav class="primary-nav" aria-label="主要メニュー">[\s\S]*?<\/nav>/, () => primaryNav(info))
    // 現在地（パンくず）：古い形（パンくず・「← …へ戻る」）を消して、見出しの前に1つの形で置く
    .replace(/^ *<p class="hero-crumb">.*<\/p>\n/m, '')
    .replace(/^ *<p class="hint-sm"><a href="\/[a-z]+\/easy">← 陳情の内容のあらまし（一覧）<\/a><\/p>\n/m, '')
    .replace(/\n*^ *<p class="small"><a href="\/trouble">← 困っていること[^\n]*\n/m, '\n')
    .replace(/^( *)(<h1\b)/m, (m, ind, h1) => (hasCrumb(info) ? `${ind}${crumb(info)}\n${ind}${h1}` : m))
    // フッター（1種類。注記・出典はページにあるものを残し、リンクと確かめた日は共通）
    .replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, (all) => footer((all.match(/<p class="small credit">[\s\S]*?<\/p>/) || [''])[0], reviewedLine(html)))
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
  const made = THEMES.flatMap((t) => PAGES.map((p) => ({ file: path.join(SITE, t.id, `${p}.html`), html: withParts(render(p, t)) })));
  const done = new Set(made.map((m) => m.file));
  const rest = htmlFiles(SITE).filter((f) => !done.has(f)).map((file) => {
    const [theme, name] = path.relative(SITE, file).split(path.sep);
    return { file, html: withParts(read(file)) };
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
