// テーマごとの「陳情の内容のあらまし」（議員・職員・住民が短時間で全体を見られる一覧）と、項目ごとのわかりやすい説明のページを作る。
// 説明は site/themes/<テーマ>/easy.js（書き方は .claude/skills/easy-explainer/SKILL.md）。
// 事実・数字・資料は asks-*.js の reason・figs・refs をそのまま使い、easy.js には言いかえた説明だけを書く。
//   node scripts/tools/easy.js         … /<テーマ>/easy と /<テーマ>/easy/<項目id> を作り直す
//   node scripts/tools/easy.js --check … 書き出さずに、古いページがあれば知らせる（npm test でも確かめる）
const fs = require('fs');
const path = require('path');
const { withParts } = require('./pages');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const ORIGIN = 'https://chinjo-action.vercel.app';
const LABEL = { kodomo: '子どもを守る', dansei: '男女平等', nihonjin: '日本人を守る', shiho: '司法への国民の声', kenko: '国民の健康', sonota: '税の公平と教育など' };
const THEMES = ['kodomo', 'dansei', 'nihonjin', 'shiho', 'kenko', 'sonota'];

const REFS_FOLD = 1250; // 項目のページの資料の一覧を折りたたむ長さ（文字数）
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function load(theme) {
  const window = {};
  for (const scope of ['national', 'local']) new Function('window', read(path.join(SITE, 'themes', theme, `asks-${scope}.js`)))(window);
  const easyFile = path.join(SITE, 'themes', theme, 'easy.js');
  if (fs.existsSync(easyFile)) new Function('window', read(easyFile))(window);
  return { asks: window.ASKS, easy: window.EASY || {} };
}

// 検索結果に「トップ › テーマ › あらまし › 項目」の道すじを出すための構造化データ（schema.org の BreadcrumbList）
function breadcrumbs(theme, list, page) {
  const items = [['陳情アクション', '/'], [LABEL[theme], `/${theme}/make`], ...list]
    .map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ORIGIN}${url}` }));
  const crumb = { '@type': 'BreadcrumbList', itemListElement: items };
  // 項目ページ・あらましは、ページ自身（WebPage）も一緒に書く。検索エンジンに、題名・説明・サイト名をはっきり伝えるため
  const graph = page ? [{ '@type': 'WebPage', name: page.title, description: page.desc, url: `${ORIGIN}${page.url}`, inLanguage: 'ja', isPartOf: { '@type': 'WebSite', name: '陳情アクション', url: `${ORIGIN}/` } }, crumb] : [crumb];
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>\n`;
}

// 関連資料のページ（refs.html）の頭とお尻を借りて、題名・説明・URL・本文だけを差し替える
function shell(theme, { title, desc, url, main, crumbs = [] }) {
  const src = read(path.join(SITE, theme, 'refs.html'));
  const head = src.slice(0, src.indexOf('<main'))
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(desc)}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${ORIGIN}${url}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title.split('｜')[0])}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(desc)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${ORIGIN}${url}`)
    .replace('</head>', `${breadcrumbs(theme, crumbs, { title, desc, url })}</head>`);
  const tail = src.slice(src.indexOf('</main>'));
  return `${head}<main id="main" class="wrap guide easy">\n${main}\n${tail}`;
}

const siteName = (theme) => (read(path.join(SITE, theme, 'refs.html')).match(/<title>[^｜]*｜([^<]*)<\/title>/) || [])[1] || '陳情アクション';
// 長い見出しの項目の、<title> 用の短い言い方（意味は同じ。ページ本文の見出しは元の label のまま）
const TITLE_SHORT = {
  'dansei/l_bias_men': '男性への思い込みも研修で扱い、男性の困難も聴く',
  'dansei/l_dv_bias': 'DV相談で「加害者は男性」という思い込みを点検',
  'dansei/l_dv_intake': 'DV相談で安全を最優先に、調停やADRも案内する',
  'dansei/l_dv_men_forms': '男性が受けるDVの形の周知と、合わせた相談',
  'dansei/l_wakamono': '男女共同参画の審議会に30歳以下の若い世代を',
  'dansei/n_kaishun': '買う側だけを罰する売買春規制の拙速な導入をしない',
  'dansei/n_kyogi': '虚偽の告訴・被害申告の実態公表と名誉回復の支援',
  'dansei/n_men_bureau': '男女共同参画局に男性の権利擁護と困難への取組を',
  'dansei/n_wakamono': '男女共同参画の施策を検討する場に若い世代を',
  'kenko/l_aed_women': '女性へのAEDの使用をためらわせない取組',
  'kenko/n_aed_women': 'AEDの使用の免責の明示と、政府広報での周知',
  'kenko/n_pachinko': 'パチンコ店の依存症対策の強化と入店制限の義務付け',
  'kenko/n_sugar': '砂糖税の導入と、食品の減糖の後押し',
  'kodomo/l_dvcrime': 'DV相談での避難と無断の転居についての案内',
  'kodomo/l_morahara': 'モラハラの訴えを具体的な言動に分けて記録する',
  'kodomo/n_reform': '無断の子の居所の変更を法律で禁じる（家族法の再改正）',
  'nihonjin/l_hate_ordinance': '差別的言動に段階的な措置を定める条例',
  'nihonjin/n_hate_equal': '差別的言動を、だれが行っても同じ基準で扱う',
  'shiho/n_bar_statement': '強制加入団体が団体の名で意見を出すときの手続',
  'sonota/l_book_display': '性的な描写のある本を児童書と分けて置かせる',
  'sonota/l_cleanup': '住民の除草・ごみ拾いの支援と高齢者への案内',
  'sonota/l_light_campaign': '交通安全の呼びかけにライトの向きの点検を入れる',
  'sonota/n_teacher_info': '教師不足の内訳と臨時的任用教員の実態を公表する',
};
const TITLE_LABEL_MAX = 33; // 検索結果に出る長さの目安（全体で約40字）。これより長い項目名は TITLE_SHORT の言い方にする
// 項目の説明ページの <title>：「項目名｜陳情アクション」。長い項目名は TITLE_SHORT（無ければ npm test が落ちる）
const easyTitle = (theme, a) => {
  const label = [...a.label].length > TITLE_LABEL_MAX ? TITLE_SHORT[`${theme}/${a.id}`] : a.label;
  if (!label) throw new Error(`${theme}/${a.id}: 項目名が長いので easy.js の TITLE_SHORT に短い言い方を足す`);
  return `${label}｜陳情アクション`;
};
const scopeText = (a) => (a.scope === 'national' ? '議会から国に意見書を出してもらう陳情' : '市区町村・都道府県に取り組んでもらう陳情');

function itemPage(theme, a, e, asks = []) {
  const url = `/${theme}/easy/${a.id}`;
  const L = [`  <p class="hint-sm"><a href="/${theme}/easy">← 陳情の内容のあらまし</a></p>`, `  <h1>${esc(a.label)}</h1>`, `  <p class="hint-sm">${scopeText(a)}</p>`];
  if (e) {
    // 主ボタンは1画面目（あらまし直下）にも置く。下のボタンは残す（2026-12-22）
    L.push('  <h2>この陳情でお願いすること</h2>', `  <p>${esc(e.what)}</p>`, `  <p class="easy-cta"><a class="btn btn-primary" href="/${theme}/make">この陳情書をつくる</a></p>`,
      '  <h2>いまは、どうなっている？</h2>', `  <p>${esc(e.now)}</p>`,
      '  <h2>どうして大事なの？</h2>', `  <p>${esc(e.why)}</p>`,
      '  <h2>変わると、どうなる？</h2>', `  <p>${esc(e.after)}</p>`);
  } else {
    L.push('  <p class="wz-notfound">説明は準備中です。下の「陳情の理由（原文）」をご覧ください。</p>', `  <p class="easy-cta"><a class="btn btn-primary" href="/${theme}/make">この陳情書をつくる</a></p>`);
  }
  if (a.figs && a.figs.length) {
    L.push('  <h2>数字で見ると</h2>');
    for (const f of a.figs) {
      L.push(`  <table><caption>${esc(f.t)}${f.unit ? `（単位：${esc(f.unit)}）` : ''}</caption><tbody>`,
        ...f.rows.map((r) => `    <tr><th scope="row">${esc(r[0])}</th><td>${esc(Number(r[1]).toLocaleString('ja-JP'))}</td></tr>`),
        `  </tbody></table>`, `  <p class="hint-sm">出典：${esc(f.src)}${f.note ? `。${esc(f.note)}` : ''}</p>`);
    }
  }
  L.push('  <details>', '    <summary>陳情の理由（陳情書に書く原文）</summary>', `    <p>${esc(String(a.reason || '').replace(/\{宛先\}/g, '（提出先の自治体）'))}</p>`, '  </details>');
  if (a.refs && a.refs.length) {
    const items = a.refs.map((r) => `    <li>${r.secondary ? '<span class="hint-sm">［解説・研究］</span>' : ''}${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.t)}</a>` : esc(r.t)}${r.note ? `（${esc(r.note)}）` : ''}</li>`);
    // 資料の文が長い項目（REFS_FOLD 字より長い）は、ページが長くならないよう折りたたむ。短い項目はそのまま開いて見せる
    const long = items.join('').replace(/<[^>]*>/g, '').replace(/\s/g, '').length > REFS_FOLD;
    L.push('  <h2>もっと調べる（資料）</h2>',
      ...(long ? [`  <details>`, `    <summary>資料${a.refs.length}件を開く</summary>`, '  <ul>', ...items, '  </ul>', '  </details>'] : ['  <ul>', ...items, '  </ul>']));
  }
  L.push('  <p class="hint-sm">この説明と陳情の文面は生成AIの助けを借りて作り、事実・数字・条文は運営者が公式資料で確かめて載せています（<a href="/about#unei">しくみ</a>・確かめられていないものは<a href="/trouble-sources">一覧</a>）。</p>');
  // 内部リンク：同じテーマの近い項目（同じ範囲＝国か自治体か、一覧の中で次の4件）と、出し方の案内
  const same = asks.filter((x) => x.scope === a.scope);
  const at = same.findIndex((x) => x.id === a.id);
  const near = same.length > 1 ? Array.from({ length: Math.min(4, same.length - 1) }, (_, i) => same[(at + 1 + i) % same.length]) : [];
  if (near.length) L.push('  <h2>同じテーマの、ほかの陳情</h2>', '  <ul>', ...near.map((x) => `    <li><a href="/${theme}/easy/${x.id}">${esc(x.label)}</a></li>`), '  </ul>');
  L.push('  <h2>出し方を知る</h2>', '  <ul>', '    <li><a href="/dashikata">陳情・請願の出し方（郵送・切手代・提出の流れ）</a></li>', '    <li><a href="/area">都道府県ごとの、議会の出し方の一覧</a></li>', '  </ul>');
  L.push(`  <p><a class="btn btn-primary" href="/${theme}/make">この陳情書をつくる</a></p>`);
  const desc = e ? e.what : `${a.label}を求める陳情の説明`;
  return { file: path.join(SITE, theme, 'easy', `${a.id}.html`), html: withParts(shell(theme, { title: easyTitle(theme, a), desc, url, main: L.join('\n'), crumbs: [['陳情の内容のあらまし', `/${theme}/easy`], [a.label, url]] })) };
}

// 内容の札（site/js/common.js の tagsOf と同じ決め方）
const tagsOf = (a) => [
  (a.refs || []).some((r) => r.secondary) && ['research', '研究の裏づけあり'],
  a.precedent && ['precedent', `他自治体で実例あり（${a.precedent}）`],
  a.lowcost && ['lowcost', '低予算で実現可能'],
].filter(Boolean);

function indexPage(theme, asks, easy) {
  const name = siteName(theme);
  const nat = asks.filter((a) => a.scope === 'national').length;
  const L = [`  <h1>陳情の内容のあらまし</h1>`,
    `  <p>「${esc(LABEL[theme])}」について出せる陳情の内容を、1ページにまとめました。全${asks.length}件（国への意見書を求めるもの${nat}件、自治体の取り組みを求めるもの${asks.length - nat}件）で、1件が1通の陳情書です。名前を押すと、説明・数字・資料が開きます。</p>`,
  ];
  // 項目名で絞り込む欄と、すべて開く・閉じる（JavaScript が動くときだけ出す：site/js/easy-index.js）。札の意味の説明は、その下
  L.push('  <div class="sum-tools" hidden>',
    '    <label class="sum-search">項目名・言葉で絞り込む<input type="search" id="sum-q" placeholder="例：養育費　相談　税" autocomplete="off"></label>',
    '    <div class="sum-btns"><button type="button" class="btn" data-sum="open">すべて開く</button><button type="button" class="btn" data-sum="close">すべて閉じる</button></div>',
    '    <p class="small sum-count" id="sum-count" role="status"></p>',
    '  </div>',
    '  <p class="hint-sm">札の意味：<span class="ask-tag ask-tag-research">研究の裏づけあり</span>論文や公的機関の報告がある　<span class="ask-tag ask-tag-precedent">他自治体で実例あり</span>ほかの自治体ですでに行っている　<span class="ask-tag ask-tag-lowcost">低予算で実現可能</span>予算がほとんど要らない。</p>');
  const cats = [...new Set(asks.map((a) => a.category || 'そのほか'))];
  for (const c of cats) {
    // 長くならないよう、分類ごとに折りたたむ（見出しを押すと開く。印刷するときと「すべて開く」で全部開く：site/js/easy-index.js）
    const inCat = asks.filter((x) => (x.category || 'そのほか') === c);
    L.push(`  <details class="sum-group">`, `    <summary><h2>${esc(c)}</h2> <small class="ask-scope">${inCat.length}件</small></summary>`);
    for (const a of inCat) {
      const tags = tagsOf(a).map(([k, t]) => `<small class="ask-tag ask-tag-${k}">${esc(t)}</small>`).join('');
      // 一覧では、札（国へ意見書・自治体の取り組み）と重なる文末を省く
      const what = (easy[a.id] ? easy[a.id].what : a.text.replace(/{宛先}/g, '提出先の自治体'))
        .replace(/と、議会から国に伝えてもらう陳情です。$/, '。').replace(/と(、議会から)?(自治体|市|県|提出先の自治体)に(お願いする|求める)(陳情|要望)です。$/, '。');
      L.push('  <section class="sum-item">',
        `    <h3><a href="/${theme}/easy/${a.id}">${esc(a.label)}</a> <small class="ask-scope">${a.scope === 'national' ? '国へ意見書' : '自治体の取り組み'}</small></h3>`,
        `    <p>${esc(what)}</p>`, tags ? `    <p class="ask-tags">${tags}</p>` : '', '  </section>');
    }
    L.push('  </details>');
  }
  L.push('  <script defer src="/js/easy-index.js"></script>');
  L.push(`  <p><a class="btn btn-primary" href="/${theme}/make">陳情書をつくる</a>　<a href="/${theme}/refs">関連資料の一覧</a></p>`);
  return { file: path.join(SITE, theme, 'easy.html'), html: withParts(shell(theme, { title: `陳情の内容のあらまし｜${name}`, desc: `「${LABEL[theme]}」のテーマで出せる陳情の内容を1ページにまとめ、何をお願いしているかを一文で説明します。項目ごとに、中学生にも読める「この陳情の意義」のページへ進めます。`, url: `/${theme}/easy`, main: L.filter(Boolean).join('\n'), crumbs: [['陳情の内容のあらまし', `/${theme}/easy`]] })) };
}

const { apply: withVersions } = require('./asset-version.js');

function all() {
  return THEMES.flatMap((theme) => {
    const { asks, easy } = load(theme);
    for (const id of Object.keys(easy)) if (!asks.some((a) => a.id === id)) throw new Error(`${theme}/easy.js の ${id} は asks にありません`);
    return [indexPage(theme, asks, easy), ...asks.map((a) => itemPage(theme, a, easy[a.id], asks))];
  }).map(({ file, html }) => ({ file, html: withVersions(html) })); // CSS・JS の ?v=（scripts/tools/asset-version.js）を付ける
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const out = all();
  const stale = out.filter(({ file, html }) => !fs.existsSync(file) || read(file) !== html);
  if (check) {
    stale.forEach(({ file }) => console.error(`古いページ：${path.relative(ROOT, file)}（node scripts/tools/easy.js）`));
    process.exitCode = stale.length ? 1 : 0;
  } else {
    for (const { file, html } of stale) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); }
    console.log(`${stale.length}ページを書き出しました（全${out.length}ページ）`);
  }
}

module.exports = { all };
