// 人権関係団体・機関リストの TSV（docs/調査/人権関係団体・機関リスト/一覧.tsv）から、読む用の一覧.md を作る。
// 実行：node scripts/tools/jinken-list.js（--check なら書き換えずに、古ければ終了コード1）
// TSV が正本。一覧.md は手で直さない。サイトには載せない（リスト作りまで）。
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', '..', 'docs', '調査', '人権関係団体・機関リスト');
const TSV = path.join(DIR, '一覧.tsv');
const MD = path.join(DIR, '一覧.md');
const COLS = ['id', '種類', '区分', '名称', '地域', '対応テーマ', '公式サイトURL', 'URL確認日', '問い合わせページURL', 'メール', 'フォーム', '電話', '相談窓口の概要', '相談窓口ページURL', '備考'];

function parse(src = fs.readFileSync(TSV, 'utf8')) {
  const lines = src.split(/\r?\n/).filter(Boolean);
  const head = lines[0].split('\t');
  const rows = lines.slice(1).map(l => Object.fromEntries(l.split('\t').map((v, i) => [head[i], v])));
  return { head, rows, cells: lines.slice(1).map(l => l.split('\t')) };
}

const isUrl = s => /^https?:\/\/\S+$/.test(s);
const isUnconfirmed = s => s.startsWith('未確認');
const link = r => isUrl(r.公式サイトURL) ? `[${r.名称}](${r.公式サイトURL})` : r.名称;

function contactCell(r) {
  const out = [];
  if (isUrl(r.問い合わせページURL)) out.push(`[問い合わせ](${r.問い合わせページURL})`); else if (r.問い合わせページURL) out.push(`問い合わせページ：${r.問い合わせページURL}`);
  if (r.メール !== '不明' && r.メール) out.push(`メール：${r.メール.replace(/ /g, '、')}`); else out.push(`メール：${r.メール}`);
  if (isUrl(r.フォーム)) out.push(`[フォーム](${r.フォーム})`); else out.push(`フォーム：${r.フォーム}`);
  out.push(`電話：${r.電話}`);
  return out.join('<br>');
}

function table(rows) {
  const h = '| 名称 | テーマ | 問い合わせ先 | 相談窓口の概要 | 備考 |';
  const lines = [h, '|---|---|---|---|---|'];
  for (const r of rows) {
    const sum = [r.相談窓口の概要, isUrl(r.相談窓口ページURL) ? `[窓口のページ](${r.相談窓口ページURL})` : ''].filter(Boolean).join('<br>');
    const note = r.備考.replace(/(https?:\/\/\S+)/g, '<$1>');
    lines.push(`| ${link(r)}（${r.id}） | ${r.対応テーマ.replace(/\|/g, '、')} | ${contactCell(r)} | ${sum} | ${note} |`);
  }
  return lines.join('\n');
}

function count(rows, key) { const m = {}; for (const r of rows) m[r[key]] = (m[r[key]] || 0) + 1; return m; }

function render() {
  const { rows } = parse();
  const coreCities = [...new Set(rows.filter(r => r.種類 === '中核市').map(r => r.地域))];
  const unconf = rows.filter(r => isUnconfirmed(r.公式サイトURL));
  const byKind = count(rows, '種類'), byKu = count(rows, '区分');
  const themes = {};
  for (const r of rows) for (const t of r.対応テーマ.split('|')) themes[t] = (themes[t] || 0) + 1;
  const uids = [...new Set(rows.flatMap(r => Object.values(r).flatMap(v => [...v.matchAll(/未確認（(U-\d{3})）/g)].map(m => m[1]))))].sort();
  const dup = rows.filter(r => r.備考.startsWith('重複：')).length;
  const noCenter = coreCities.filter(c => !rows.some(r => r.種類 === '中核市' && r.区分 === '男女共同参画センター' && r.地域 === c));
  const fmt = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join('、');
  const sec = (title, filt) => `## ${title}\n\n${table(rows.filter(filt))}\n`;
  return `# 人権関係団体・機関リスト（第3版：全国組織・各地の弁護士会・社会福祉協議会・法務局・法テラスまで）

陳情の提出先・要望先、連携・周知先、サイトに載せる相談先に使うための、人権に関わる団体・機関の一覧。**サイトにはまだ載せていない**（リスト作りまで）。正本は [一覧.tsv](一覧.tsv)（タブ区切り・UTF-8）で、この一覧.md は \`node scripts/tools/jinken-list.js\` が TSV から作る（手で直さない。\`npm test\` が古さを見つける）。

- 作成日：2026-12-24。URLは、この日に本文だけを取得して開けたもの（HTTP 200、転送後のURLを書いた）だけを書いた。開けなかったものは URL を書かず「未確認（U-番号）」とし、試したURLと理由は [一次資料に当たれていない資料.md](../一次資料に当たれていない資料.md) の ${uids.join('・')} に残した。
- 件数（${rows.length}件）：種類別 ${fmt(byKind)}／区分別 ${fmt(byKu)}／公式サイトURLが未確認 ${unconf.length}件。テーマ別（複数に数える）：${fmt(themes)}。
- 「未確認」は、ページを開けず確かめられなかったもの。「不明」は、ページは開けたが、確認したページ（公式サイトのページと、そこから辿った問い合わせのリンク先）に載っていなかったもの。「記載なし」とは言い切れない。
- メール・フォーム・電話は、公式ページから機械的に抜いた値。担当課の直通とは限らず（県庁の代表番号が先に出ることがある）、サイト全体の問い合わせ先のこともある。使う前に当該ページで確かめること。メールのうち webmaster・広報・メルマガの宛先は除いたが、取りこぼしがありうる。フォームは、入力欄（textarea）のあるページだけを書いた。
- 男女共同参画の担当課・センターの名称・住所・電話は、内閣府男女共同参画局の一覧（[担当部署](https://www.gender.go.jp/policy/chihou_renkei/pref_tantou.html)・[総合的な施設](https://www.gender.go.jp/policy/chihou_renkei/pref_shisetsu.html)）による。各 URL は、その一覧の「リンク」ページから辿った先。
- 都道府県の人権担当部署は、各県の公式サイトのトップページと分野ページから、人権のページを機械的に探して決めた。部署名が県のページに書いてあるものは部署名、分野のページだけのものは「（…の分野ページ）」と書いた。担当課の確認は、県のページで行うこと。
- 対応テーマ：人権一般・男女共同参画・DV・性暴力・子ども・親子・男性支援・ひとり親・障害・外国人・司法・陳情・請願の提出先。
- 政令指定都市（20市）と中核市（62市）：各市に「人権担当部署」「男女共同参画担当課」の行を1つずつ、市の男女共同参画センターは見つけた分だけ行にした。中核市の一覧は、日本語版ウィキペディアの「中核市」（Category:中核市、2026-11-23 版）の62市で、総務省の公表資料では突き合わせていない。公式サイトのURLはウィキデータの値を出発点にし、実際に開いて確かめた。人権担当・男女共同参画のページは、各市のトップページから、リンクの文言（人権・男女共同参画・男女平等など）を機械的にたどって探した。部署名は、その市のページに書いてあったものだけを書き、書いてなかったものは「人権担当部署（人権のページ）」「男女共同参画担当部署（男女共同参画のページ）」とした。電話は、そのページの電話欄の最初の番号（多くは市役所の代表）で、担当課の直通とは限らない。
- 政令指定都市の男女共同参画担当課とセンターの名称・住所・電話は、内閣府男女共同参画局の同じ一覧（都道府県の表の下の「政令都市」の表）による。そのリンク先が開けなかった分は、市のサイトから辿ったページを書き、備考に書いた。
- 二重に数えない工夫：人権と男女共同参画を同じ課が担う市は、人権担当と男女共同参画担当に同じ部署の行が2つできる。後の行の備考を「重複：（id）と同じ部署…」で始めた（${dup}行）。部署の数を数えるときは、この行を除く。県と市の共用施設は、URL・サイトのホスト・住所を都道府県の行と突き合わせたが、見つからなかった。
- 市の男女共同参画センターの行がない中核市（${noCenter.length}市）：${noCenter.join('、')}。市が運営するセンターが見つからなかったもので、「ない」とは限らない（県のセンターを使っている市、担当課が窓口を兼ねる市もある）。
- 第3版で足したもの（入口を、自治体のサイトから、全国組織の公式な一覧に変えた）：
  - 弁護士会 60（日弁連「全国の弁護士会・弁護士会連合会」の一覧の名称・電話に、各会のサイトを突き合わせた）。
  - 都道府県社会福祉協議会 47と全国社協（WAM NET「都道府県社会福祉協議会」のリンク集から辿った）。
  - 法務局・地方法務局 50（法務省「都道府県人権擁護委員連合会一覧表」から辿った。人権擁護委員連合会は法務局の行の備考に書き、別の行にしない）。
  - 法テラス地方事務所 50（法テラスの「お近くの法テラス（地方事務所一覧）」から辿った）。
  - 国連の日本事務所・難民支援などの国際機関、大学の人権・ハラスメントの窓口、部落・アイヌ・自死対策・貧困・依存症・労働・性的少数者・犯罪被害者などの全国団体（団体のサイトを開いて、タイトルが団体名と合うことを確かめた。サイトのタイトルが別の団体・会社のものだった \`moyai.net\`・\`facil.jp\`・\`jice.or.jp\`・\`jfmh.org\` は入れていない）。
  - 既存の行とURLのホストが同じ団体は足していない（重複）。
- 範囲の外：特別区・政令市と中核市以外の市町村、民間企業、個人。次に広げるなら、当事者団体の都道府県組織、市区町村の社会福祉協議会、特例市・一般市、各大学の人権センター。

${sec('1. 国の機関', r => r.種類 === '国')}
${sec('2. 専門職団体', r => r.種類 === '専門職団体')}
${sec('3. 全国規模のNPO・当事者団体など', r => r.種類 === 'NPO等')}
${sec('4. 都道府県の人権担当部署', r => r.種類 === '都道府県' && r.区分 === '人権担当部署')}
${sec('5. 都道府県の男女共同参画担当課', r => r.種類 === '都道府県' && r.区分 === '男女共同参画担当課')}
${sec('6. 都道府県の男女共同参画センター', r => r.種類 === '都道府県' && r.区分 === '男女共同参画センター')}
${sec('7. 政令指定都市の人権担当部署', r => r.種類 === '政令指定都市' && r.区分 === '人権担当部署')}
${sec('8. 政令指定都市の男女共同参画担当課', r => r.種類 === '政令指定都市' && r.区分 === '男女共同参画担当課')}
${sec('9. 政令指定都市の男女共同参画センター', r => r.種類 === '政令指定都市' && r.区分 === '男女共同参画センター')}
${sec('10. 中核市の人権担当部署', r => r.種類 === '中核市' && r.区分 === '人権担当部署')}
${sec('11. 中核市の男女共同参画担当課', r => r.種類 === '中核市' && r.区分 === '男女共同参画担当課')}
${sec('12. 中核市の男女共同参画センター', r => r.種類 === '中核市' && r.区分 === '男女共同参画センター')}
${sec('13. 法務局・地方法務局（人権相談・人権擁護委員）', r => r.種類 === '法務局')}
${sec('14. 法テラス地方事務所', r => r.種類 === '法テラス')}
${sec('15. 弁護士会・弁護士会連合会', r => r.種類 === '弁護士会')}
${sec('16. 社会福祉協議会', r => r.種類 === '社会福祉協議会')}
${sec('17. 国際機関の日本事務所', r => r.種類 === '国際機関')}
${sec('18. 大学・研究機関', r => r.種類 === '大学・研究機関')}`;
}

function validate() {
  const { head, rows, cells } = parse();
  const errors = [];
  if (head.join('\t') !== COLS.join('\t')) errors.push('列の並びが違う');
  const ids = new Set();
  rows.forEach((r, i) => {
    const w = `${r.id || i + 2}`;
    if (cells[i].length !== COLS.length) errors.push(`${w}：列の数が違う`);
    if (ids.has(r.id)) errors.push(`${w}：id が重なっている`); ids.add(r.id);
    if (!['国', '専門職団体', 'NPO等', '都道府県', '政令指定都市', '中核市', '弁護士会', '社会福祉協議会', '法テラス', '法務局', '国際機関', '大学・研究機関'].includes(r.種類)) errors.push(`${w}：種類が決まりにない`);
    const u = r.公式サイトURL;
    if (isUnconfirmed(u)) {
      if (!/^未確認（U-\d{3}）$/.test(u)) errors.push(`${w}：未確認には（U-番号）を付ける`);
      if (r.URL確認日) errors.push(`${w}：未確認なのに確認日がある`);
    } else {
      if (!/^https?:\/\/[^\s]+$/.test(u)) errors.push(`${w}：公式サイトURLが URL でも「未確認」でもない`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.URL確認日)) errors.push(`${w}：確認日がない`);
    }
    for (const k of ['問い合わせページURL', 'メール', 'フォーム', '電話', '相談窓口の概要']) if (/未確認/.test(r[k]) && !/（U-\d{3}）/.test(r[k])) errors.push(`${w}：${k}の未確認に番号がない`);
    if (!r.対応テーマ) errors.push(`${w}：対応テーマが空`);
    const m = r.備考.match(/^重複：([A-Z]+\d+)/);
    if (m && !rows.some(x => x.id === m[1])) errors.push(`${w}：重複の相手 ${m[1]} がない`);
  });
  // 政令指定都市20市・中核市62市に、人権担当部署と男女共同参画担当課の行が1つずつある
  for (const [kind, n] of [['政令指定都市', 20], ['中核市', 62]]) {
    const cities = new Set(rows.filter(r => r.種類 === kind).map(r => r.地域));
    if (cities.size !== n) errors.push(`${kind}が${n}市でない（${cities.size}市）`);
    for (const c of cities) for (const ku of ['人権担当部署', '男女共同参画担当課']) {
      const k = rows.filter(r => r.種類 === kind && r.地域 === c && r.区分 === ku).length;
      if (k !== 1) errors.push(`${c}の${ku}の行が${k}つ`);
    }
  }
  return errors;
}

if (require.main === module) {
  const md = render();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(MD) || fs.readFileSync(MD, 'utf8') !== md) { console.error('一覧.md が古い。node scripts/tools/jinken-list.js'); process.exit(1); }
  } else fs.writeFileSync(MD, md);
}
module.exports = { render, parse, validate, MD, TSV };
