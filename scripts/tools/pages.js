// 1. templates/ のページから、テーマごとのページ（kodomo/labels.html など）を作る。
//    テーマの間で名前と URL しか違わないページだけをここで作る。index.html・guide.html・refs.html は中身がテーマごとに違うので、直接直す。
// 2. 全ページに共通の部品（ヘッダーのテーマ切り替えと6項目のメニュー、現在地のパンくず、フッター）を、ここに書いた1つの形にそろえる。
//    部品を直すときは、このファイルの primaryNav・crumb・footer を直して実行する（HTML を1ページずつ直さない）。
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
  { id: 'sonota', label: 'その他（税・教育）', site: '税の公平と教育を守る陳情アクション', ogAlt: '税の公平と、公立の学校を守る施策を、地方議会に。' },
];
const PAGES = ['labels', 'make'];

// Windows で取り出すと改行が CRLF になるので、LF にそろえてから比べる
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function render(page, theme) {
  const src = read(path.join(ROOT, 'templates', `${page}.html`));
  return src.replaceAll('{{id}}', theme.id)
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
  ['/about', 'しくみと運営者'], ['/trouble', '困っていること'], ['/trouble#support', '応援する'], ['/feedback', 'ご意見・質問'],
  ['/dashikata', '陳情の出し方'], ['/area', '都道府県別の出し方'], ['/public-comment', '募集中のパブコメ'], ['/search', 'さがす'], ['/kaito', '通った要望'], ['/privacy', '情報の扱い・Cookie'],
  ['https://x.com/chinjoaction', 'X（更新情報）', true], ['https://github.com/shin1007/chinjo-action', 'GitHub（改善の提案も）', true],
];
const footer = (credit, reviewed) => [
  '<footer class="site-footer">',
  `  <div class="wrap"><nav class="footer-links" aria-label="サイトの案内">${FOOTER_LINKS.map(([h, t, ext]) => `<a href="${h}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`).join('')}</nav>`,
  `    <p class="small">${DISCLAIMER}</p>${credit ? `\n    ${credit}` : ''}</div>`,
  reviewed.trimEnd(),
  '</footer>',
].filter(Boolean).join('\n');

// ヘッダーのメニュー：4本柱（陳情・請願／要望書／手紙／パブコメ）と、「その他」（運営について・応援する）。全ページ同じで、移動しても増減しない。テーマの選択は /chinjo の中だけに置く
// 4本柱の入口は /chinjo・/letter・/iken・/public-comment。テーマのページ・出し方・おまかせ・受け付け方は「陳情・請願」、通った要望は「意見書」に属する
// いま開いているページが属する項目に aria-current を付ける（そのページ自体なら "page"、同じ分類の別ページなら "true"）
const NAV_OF = { make: 'chinjo', labels: 'chinjo', easy: 'chinjo', refs: 'chinjo', world: 'chinjo', guide: 'chinjo' };
const NAV_OF_TOP = { chinjo: 'chinjo', iken: 'iken', letter: 'letter', omakase: 'chinjo', kakunin: 'chinjo', dashikata: 'chinjo', area: 'chinjo', 'public-comment': 'pubcom', kaito: 'iken', about: 'about', privacy: 'about', horitsu: 'about', unei: 'about', feedback: 'about', search: 'search', trouble: 'support', coverage: 'support', 'trouble-sources': 'support', ouen: 'support' };
const MORE_NAV = [['about', '/about', '運営について'], ['support', '/trouble#support', '応援する']];
const primaryNav = (info) => {
  const link = ([key, href, text, attr = '']) => {
    const cur = info.nav === key ? (href.replace(/#.*/, '') === info.path || (key === 'support' && info.path === '/trouble') ? ' aria-current="page"' : ' aria-current="true"') : '';
    return `<a href="${href}"${attr}${cur}>${text}</a>`;
  };
  const here = MORE_NAV.some(([key]) => info.nav === key);
  return [
    '    <nav class="primary-nav" aria-label="主要メニュー">',
    ...PILLARS.map((p) => `      ${link([p.key, p.href, p.nav, ` title="${p.name}"`])}`),
    `      <details class="more-menu"><summary${here ? ' aria-current="true"' : ''}>その他</summary><div class="more-nav">${MORE_NAV.map((x) => link(x)).join('')}</div></details>`,
    '    </nav>',
  ].join('\n');
};

// 4本柱（陳情・請願／意見書／議員への手紙／パブコメ）。名前・目的・「誰に届くか・何が起きるか・お金と手間」は templates/pillars.json の1か所に書く。
// ヘッダーのメニュー・トップの「どれを選ぶ？」・各入口ページの3つの説明・「ほかの届け方」は、すべてここから作る
const PILLARS = JSON.parse(read(path.join(ROOT, 'templates', 'pillars.json')));
const pillarChoose = () => [
  '<!-- part:pillar-choose（templates/pillars.json から scripts/tools/pages.js で書き込む。ここを直接直さない） -->',
  '    <nav class="pillar-choose" aria-labelledby="pillar-choose-h">',
  '      <h2 id="pillar-choose-h">4つの方法から、目的に合うものを選ぶ</h2>',
  '      <p class="pillar-choose-lead">伝えたい相手と目的で、方法が変わります。4つは並んだ選択肢で、どれが上ということはありません。</p>',
  '      <div class="top-region" id="topRegion" hidden>',
  '        <p class="top-region-label" id="topRegionLabel">住んでいる地域（任意）：入れると、下の4枚のカードに、その地域での扱い（郵送できるか、住民以外も出せるか など）が出ます</p>',
  '        <p class="top-region-priv"><b>住所は要りません。</b>入れた地域は、このブラウザにだけ残し、サイトの運営者には送りません（郵便番号で入れたときは、上3けたの地域データだけを読み込みます）。</p>',
  '        <div class="top-region-sample" id="topRegionSample"><b>表示の見本</b>（「○○市」と入れた場合の一例です）<span>○○市議会に、住んでいる人が陳情を出す場合：郵送・持参で出せます。議会で話し合われます（審査）。</span></div>',
  '        <div class="top-region-box" id="topRegionBox"></div>',
  '        <p class="top-region-summary" id="topRegionSummary" hidden></p>',
  '        <p class="sr-only" id="topRegionStatus" role="status"></p>',
  '        <details class="top-region-note"><summary>入力した地域の扱い</summary><p>入力した地域は、このブラウザにだけ保存します。表示のために、その地域のデータ（都道府県ごと、郵便番号は上3けた）をこのサイトから読み込みます（<a href="/privacy">くわしく</a>）。</p></details>',
  '      </div>',
  '      <ul class="pillar-grid">',
  ...PILLARS.map((p, i) => `        <li class="pillar-card"><a class="pillar-main" href="${p.href}"><span class="pillar-no">${i + 1}</span><span class="pillar-goal">${p.goal}</span><b class="pillar-name">${p.name}</b><span class="pillar-sub">${p.sub}</span><span class="pillar-eg">たとえば：「${p.example}」</span><span class="pillar-who">届く先：${p.who.replace(/。.*$/, '')}</span><span class="pillar-cost">お金と手間：${p.costShort}</span><span class="pillar-here" data-here="${p.key}" hidden></span><span class="pillar-go">この方法を見る →</span></a><a class="pillar-act btn" href="${p.href}${p.ctaHref}">${p.cardCta} →</a></li>`),
  '      </ul>',
  '      <div class="pillar-other small">',
  '        <p class="pillar-other-h">ほかの方法</p>',
  '        <ul>',
  '          <li><a href="https://form.cao.go.jp/kokumin_koe/opinion-0016.html" target="_blank" rel="noopener">国への提案</a>：国の法律や決まりを見直してほしいとき、内閣府の受付フォームから送れます（外部サイト）。</li>',
  '          <li><a href="/kodomo/guide#kaiji">役所の書類を見せてもらう（開示請求）</a>：予算や件数など、役所が持つ資料を確かめたいとき。意見を伝える方法ではありません。</li>',
  '        </ul>',
  '      </div>',
  '    </nav>',
  '<!-- /part:pillar-choose -->',
].join('\n');
// 不安の解消（4本柱で同じ文言を使う）。「断られたら？」は各柱のページに同じ1行、「公開される範囲」は氏名・住所を入れる欄のすぐ上に出す。文言はここだけに書く
// 根拠：憲法第16条・請願法第6条は、請願をしたことで差別待遇を受けないと定める（e-Gov 法令検索の原文で確認、2026-12-31）。
//   要望書・手紙・パブコメについて同じ趣旨の定めを確かめた一次資料はまだない（一次資料に当たれていない資料.md の U-071）
const REFUSE = '採択・採用されなくても、出したことであなたが不利益を受けることはありません。';
const REFUSE_BASIS = '請願については、憲法第16条と請願法第6条が「請願をしたためにいかなる差別待遇も受けない」と定めています。';
const reassureRefuse = (p) => `<p class="reassure reassure-refuse"><b>断られても大丈夫です。</b>${REFUSE}${['chinjo', 'iken'].includes(p.key) ? `<small>${REFUSE_BASIS}</small>` : ''}</p>`;
const PUBLIC = {
  petition: '入れた住所・氏名は、陳情書に載ります。議会によっては、会議録・議会のホームページ・議会だよりに載ることがあり、誰でも見られます。この画面に入れた内容は、サーバーには送られません。',
  request: '入れた住所・氏名は、要望書に載ります。公開のされ方は自治体ごとに違うので、出す先の案内で確かめてください。この画面に入れた内容は、サーバーには送られません。',
  letter: '手紙は公開されません。入れた氏名・連絡先は、この画面の手紙の中だけに入り、サーバーには送られません（下書きにも残しません）。',
};
const publicNotice = (kind) => `<p class="reassure reassure-public"${kind === 'letter' ? '' : ` data-kind="${kind}"${kind === 'request' ? ' hidden' : ''}`}><b>ここに入れたことの公開範囲</b>${PUBLIC[kind]}</p>`;
const pillarFacts = (p) => [
  '<!-- part:pillar-facts（templates/pillars.json から scripts/tools/pages.js で書き込む。ここを直接直さない） -->',
  `<p class="pillar-verdict"><b>${p.verdict}</b></p>`,
  `<p class="pillar-cta"><a class="btn btn-primary" href="${p.ctaHref}">${p.ctaLabel}</a></p>`,
  `<p class="pillar-lead">${p.lead}</p>`,
  '<dl class="pillar-facts">',
  `  <div><dt>誰に届くか</dt><dd>${p.who}</dd></div>`,
  `  <div><dt>何が起きるか</dt><dd>${p.what}</dd></div>`,
  `  <div><dt>お金と手間</dt><dd>${p.cost}</dd></div>`,
  '</dl>',
  reassureRefuse(p),
  '<!-- /part:pillar-facts -->',
].join('\n');
const pillarOthers = (self) => [
  '<!-- part:pillar-others（templates/pillars.json から scripts/tools/pages.js で書き込む。ここを直接直さない） -->',
  '<nav class="pillar-others" aria-labelledby="pillar-others-h">',
  '  <h2 id="pillar-others-h">ほかの届け方</h2>',
  '  <ul>',
  ...PILLARS.filter((p) => p.key !== self).map((p) => `    <li><a href="${p.href}"><b>${p.name}</b></a>：${p.goal}</li>`),
  '    <li><a href="/#compare">7つの手段の違いの表</a>も、トップページにあります。</li>',
  '  </ul>',
  '</nav>',
  '<!-- /part:pillar-others -->',
].join('\n');

// ページの種類（canonical の URL から決める）。テーマのページは /<テーマ>/<ページ>、項目のページは /<テーマ>/easy/<項目>
const TOP_TITLES = {
  about: 'しくみと運営者', coverage: '人口カバー率', kaito: '通った要望を探す', kakunin: '議会への出し方を確かめる', letter: '議員への手紙',
  'public-comment': 'いま募集中のパブリックコメント', feedback: 'ご意見・質問', horitsu: '法律相談・代筆をしない理由', omakase: 'おまかせ郵送',
  ouen: '応援について', privacy: 'サイトの情報の扱い', trouble: '困っていること', 'trouble-sources': '一次資料が見つからないこと', unei: '運営が出したもの・出す予定',
  chinjo: '陳情・請願', dashikata: '陳情・請願の出し方ガイド', area: '都道府県ごとの陳情・請願の出し方', iken: '要望書（役所あて）',
  404: 'ページが見つかりません', search: 'サイト内をさがす',
};
const THEME_TITLES = { make: '陳情書をつくる', labels: '郵送用の宛名ラベル', guide: 'このテーマの書き方のコツ', refs: '関連資料', easy: '陳情の内容のあらまし', world: '国際比較のデータ' };
function pageInfo(html) {
  const m = html.match(/<link rel="canonical" href="https:\/\/chinjo-action\.vercel\.app(\/[^"]*)">/);
  const path_ = m ? m[1] : (html.includes('page-404') ? '/404' : '');
  const segs = path_.split('/').filter(Boolean);
  const theme = THEMES.find((t) => t.id === segs[0]);
  const name = theme ? segs[1] : segs[0];
  const item = theme && segs[1] === 'easy' && segs[2];
  return { path: path_, theme, name, item, sub: !theme && name === 'area' ? segs[1] : undefined, nav: theme ? NAV_OF[name] : NAV_OF_TOP[name] };
}

// 現在地（パンくず）。全ページこの1つの形（トップページ自体は除く）。項目のページは最後が「陳情の内容のあらまし」へのリンク
function crumb(info, html = '') {
  const a = (h, t) => `<a href="${h}">${t}</a>`;
  const trail = [a('/', '陳情アクション')];
  if (info.theme) {
    trail.push(a('/chinjo', '陳情・請願'));
    trail.push(`<span>${info.theme.label}</span>`);
    if (info.item) trail.push(a(`/${info.theme.id}/easy`, '陳情の内容のあらまし'));
    else trail.push(`<b aria-current="page">${THEME_TITLES[info.name]}</b>`);
  } else {
    if (['omakase', 'kakunin', 'dashikata', 'area'].includes(info.name)) trail.push(a('/chinjo', '陳情・請願'));
    if (info.name === 'kaito') trail.push(a('/iken', '要望書（役所あて）'));
    if (info.name === 'coverage' || info.name === 'trouble-sources') trail.push(a('/trouble', info.name === 'coverage' ? '運営が困っていること' : '困っていること'));
    if (info.sub) trail.push(a('/area', TOP_TITLES.area));
    trail.push(`<b aria-current="page">${info.sub ? ((html.match(/<h1>(.*?)の陳情・請願の出し方<\/h1>/) || [])[1] || TOP_TITLES.area) : TOP_TITLES[info.name]}</b>`);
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
// 相談窓口（トップと /about で同じものを出す）。templates/parts/consult.html を直して実行する
const CONSULT = () => read(path.join(ROOT, 'templates', 'parts', 'consult.html')).trimEnd();
// /about では、同じ部品を「要点（太字の見出しだけ）＋陳情・請願のページへのリンク」に縮める（ページが長くならないように）。
// 事実は足さず、before.html の「気をつけること」の太字の見出しを抜き出して並べる。トップ（/）は全文を出す
const BEFORE_SHORT = () => {
  const full = BEFORE();
  const warn = full.slice(full.indexOf('<div class="before-group before-warn">'), full.indexOf('</ul>'));
  const leads = [...warn.matchAll(/<li><b>([^<]*)<\/b>/g)].map((m) => m[1]);
  return [
    '<!-- part:short-before（templates/parts/before.html から scripts/tools/pages.js で書き込む。ここを直接直さない。陳情・請願のページは全文、ここは要点だけ） -->',
    '    <h2 id="before-h" data-toc="出す前に">出す前に知っておいてほしいこと</h2>',
    '    <p>気をつけることの要点です。くわしい説明と、採択されたとき・不採択や「継続審査」になったときのことは、<a href="/chinjo#before-h">陳情・請願のページの「出す前に知っておいてほしいこと」</a>にあります。</p>',
    '    <ul>',
    ...leads.map((t) => `      <li>${t}</li>`),
    '    </ul>',
    '<!-- /part:short-before -->',
  ].join('\n');
};

// 長いページの目次（見出しジャンプ）。全ページ共通の1つの形（<nav class="page-toc">）で、見出し（h2）と data-toc を付けた部品から作る
// 目次を付けるページ：テーマ配下は関連資料・国際比較のデータ、トップ階層は下の TOC_TOP。出し方ガイドは、上部の「ガイド内メニュー」（guide-menu）が目次を兼ねる
// h2 に data-toc="短い名前" を付けると、目次ではその名前で出す（data-toc="" なら目次に出さない）。h2 以外の部品（検索欄など）にも data-toc と id を付ければ目次に入る。id のない h2 には id（toc-番号）を付ける
const TOC_TOP = new Set(['about', 'privacy', 'coverage', 'trouble', 'trouble-sources', 'unei']);
const TOC_THEME = new Set(['refs', 'world']);
function withToc(html, info) {
  if (!(info.theme ? TOC_THEME.has(info.name) : TOC_TOP.has(info.name))) return html;
  const body = html.replace(/ *<nav class="page-toc"[\s\S]*?<\/nav>\n/, '');
  const from = body.indexOf('<main'), to = body.indexOf('</main>');
  if (from < 0 || to < 0) return html;
  let n = 0;
  let main = body.slice(from, to).replace(/<h2\b([^>]*)>/g, (m, attrs) => (/\bid="/.test(attrs) ? m : `<h2 id="toc-${++n}"${attrs}>`));
  const entries = [];
  for (const m of main.matchAll(/<(h2)\b([^>]*)>([\s\S]*?)<\/h2>|<([a-z0-9]+)\b([^>]*\bdata-toc="[^"]*"[^>]*)>/g)) {
    const attrs = m[2] ?? m[5];
    const id = (attrs.match(/\bid="([^"]*)"/) || [])[1];
    const label = (attrs.match(/\bdata-toc="([^"]*)"/) || [])[1] ?? (m[3] || '').replace(/<[^>]*>/g, '').trim();
    if (id && label) entries.push({ id, label, at: m.index });
  }
  if (entries.length < 3) return html;
  const nav = `<nav class="page-toc" aria-label="このページの目次"><b>もくじ</b>${entries.map((e) => `<a href="#${e.id}">${e.label}</a>`).join('')}</nav>\n`;
  const lineStart = main.lastIndexOf('\n', entries[0].at) + 1;
  main = `${main.slice(0, lineStart)}  ${nav}${main.slice(lineStart)}`;
  return body.slice(0, from) + main + body.slice(to);
}

// 構造化データ（schema.org・JSON-LD）。ページ自身が持つもの（トップの WebSite・項目ページの BreadcrumbList など）が無いページに、
// <title>・説明・URL から作った WebPage（ページの種類に合うもの）とパンくず（BreadcrumbList）を、data-auto を付けた1つの script で書く
const ORIGIN = 'https://chinjo-action.vercel.app';
const LD_TYPE = { about: 'AboutPage', feedback: 'ContactPage', coverage: 'CollectionPage', kaito: 'CollectionPage', 'public-comment': 'CollectionPage', unei: 'CollectionPage' };
function withJsonLd(html, info) {
  const body = html.replace(/<script type="application\/ld\+json" data-auto>[\s\S]*?<\/script>\n/, '');
  if (/application\/ld\+json/.test(body) || /<meta name="robots"[^>]*noindex/.test(body) || !info.path) return body;
  const title = (body.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (body.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!title || !desc) return body;
  const unesc = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const url = ORIGIN + info.path;
  const site = { '@type': 'WebSite', name: '陳情アクション', url: `${ORIGIN}/` };
  const page = info.theme && info.name === 'make'
    ? { '@type': 'WebApplication', applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'JPY' } }
    : { '@type': LD_TYPE[info.name] || 'WebPage' };
  const graph = [{ ...page, name: unesc(title), description: unesc(desc), url, inLanguage: 'ja', ...(REVIEWED[info.path] ? { dateModified: REVIEWED[info.path] } : {}), isPartOf: site }]; // dateModified は「中身を確かめた日」
  const names = info.theme ? [info.theme.label, THEME_TITLES[info.name]] : [TOP_TITLES[info.name]];
  const trail = [['陳情アクション', '/'], ...(info.theme ? [[names[0], `/${info.theme.id}/make`]] : []), ...(hasCrumb(info) ? [[unesc(title).split('｜')[0], info.path]] : [])];
  if (trail.length > 1) graph.push({ '@type': 'BreadcrumbList', itemListElement: trail.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + u })) });
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return body.replace('</head>', () => `<script type="application/ld+json" data-auto>${json}</script>\n</head>`);
}

// ページの種類ごとの CSS。全ページ共通の style.css に加えて、その種類のページだけが使う分を読む（軽いページの読み込みを減らす）。
//   app.css … 作成画面・ラベル・手紙・おまかせ ／ top.css … トップ ／ pubcom.css … パブコメ・通った要望 ／ misc.css … そのほかの単独ページ
//   ガイド・資料・項目の説明（/<テーマ>/guide・refs・world・easy）は style.css だけ。
// どのクラスがどの CSS にあるかは、test/css-bundles.test.js が確かめる（ページが使うクラスの CSS を読み込み忘れていないか）。
const cssBundle = (info) => {
  if (info.theme) return ['make', 'labels'].includes(info.name) ? 'app' : null;
  if (info.path === '/') return 'top';
  if (['letter', 'omakase'].includes(info.name)) return 'app';
  if (info.name === 'chinjo') return 'top';
  if (['iken', 'dashikata', 'area'].includes(info.name)) return null;
  if (['public-comment', 'kaito'].includes(info.name)) return 'pubcom';
  return info.name ? 'misc' : null;
};

function withParts(html0) {
  const html = withJsonLd(withToc(html0, pageInfo(html0)), pageInfo(html0));
  const info = pageInfo(html);
  return html
    .replace(/<!-- part:pillar-choose[\s\S]*?<!-- \/part:pillar-choose -->/, () => pillarChoose())
    .replace(/<!-- part:pillar-facts[\s\S]*?<!-- \/part:pillar-facts -->/, (m) => { const p = PILLARS.find((x) => x.href === `/${info.name}`); return p ? pillarFacts(p) : m; })
    .replace(/<!-- part:pillar-others[\s\S]*?<!-- \/part:pillar-others -->/, (m) => { const p = PILLARS.find((x) => x.href === `/${info.name}`); return p ? pillarOthers(p.key) : m; })
    .replace(/<!-- part:reassure-public (\w+)[^>]*?-->[\s\S]*?<!-- \/part:reassure-public -->/g, (_, kind) => `<!-- part:reassure-public ${kind}（scripts/tools/pages.js の PUBLIC から書き込む。ここを直接直さない） -->\n${publicNotice(kind)}\n<!-- /part:reassure-public -->`)
    .replace(/<!-- part:before（[\s\S]*?<!-- \/part:before -->/, () => BEFORE())
    .replace(/<!-- part:short-before[\s\S]*?<!-- \/part:short-before -->/, () => BEFORE_SHORT())
    .replace(/<!-- part:consult（[\s\S]*?<!-- \/part:consult -->/, () => CONSULT())
    .replace(/(<link rel="stylesheet" href="\/css\/style\.css[^>]*>)\n((?:<link rel="stylesheet" href="\/css\/(?:app|top|pubcom|misc)\.css[^>]*>\n)*)/, (_, base, old) => {
      const b = cssBundle(info);
      if (!b) return `${base}\n`;
      const keep = old.match(new RegExp(`<link rel="stylesheet" href="/css/${b}\\.css[^>]*>\\n`)); // 指紋（?v=）は asset-version.js が付けるので、あれば残す
      return `${base}\n${keep ? keep[0] : `<link rel="stylesheet" href="/css/${b}.css">\n`}`;
    })
    .replace(/ {4}<details class="theme-menu">[\s\S]*?<\/details>\n/, '')
    .replace(/ *<nav class="primary-nav" aria-label="主要メニュー">[\s\S]*?<\/nav>/, () => primaryNav(info))
    // 現在地（パンくず）：古い形（パンくず・「← …へ戻る」）を消して、見出しの前に1つの形で置く
    .replace(/^ *<p class="hero-crumb">.*<\/p>\n/m, '')
    .replace(/^ *<p class="hint-sm"><a href="\/[a-z]+\/easy">← 陳情の内容のあらまし<\/a><\/p>\n/m, '')
    .replace(/\n*^ *<p class="small"><a href="\/trouble">← 困っていること[^\n]*\n/m, '\n')
    .replace(/^( *)(<h1\b)/m, (m, ind, h1) => (hasCrumb(info) ? `${ind}${crumb(info, html)}\n${ind}${h1}` : m))
    // フッター（1種類。注記・出典はページにあるものを残し、リンクと確かめた日は共通）
    .replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, (all) => footer((all.match(/<p class="small credit">[\s\S]*?<\/p>/) || [''])[0], reviewedLine(html)))
    // 本文へ移動（キーボード・読み上げで使う人が、毎回ヘッダーを通らずに済むように。Tab を押したときだけ見える）
    .replace(/(<body[^>]*>)\n(?:<a class="skip-link"[^\n]*\n)?/, (_, body) => `${body}\n${SKIP}\n`)
    .replace(/<main(?! id="main")([^>]*)>/, '<main id="main"$1>')
    // 閲覧数（Vercel Web Analytics。Cookie を使わず、同じドメインから読む。/privacy に書いている）
    // 専門用語の「？」ボタン（site/js/glossary.js）は、本文を読む入口のページにだけ付ける。指紋（?v=）は asset-version.js が付けるので、あれば残す
    .replace(/(<script defer src="\/js\/glossary\.js[^>]*><\/script>\n)?(?:<script defer src="\/_vercel\/insights\/script\.js"><\/script>\n)?<\/body>/, (_, old) => `${GLOSSARY_PAGES.has(info.path) ? (old || '<script defer src="/js/glossary.js"></script>\n') : ''}${ANALYTICS}\n</body>`)
    // スマホのブラウザの上の帯の色を、ヘッダーと同じ色にする（明るい表示・暗い表示）
    .replace(/(<meta name="viewport"[^>]*>)\n(?:<meta name="theme-color"[^\n]*\n)*/, (_, vp) => `${vp}\n${THEME_COLOR}\n`);
}
const GLOSSARY_PAGES = new Set(['/', '/chinjo', '/iken', '/letter', '/public-comment', '/dashikata']);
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
  const rest = htmlFiles(SITE).filter((f) => !done.has(f)).map((file) => ({ file, html: withParts(read(file)) }));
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

module.exports = { cssBundle, pages, withParts, REVIEWED };
