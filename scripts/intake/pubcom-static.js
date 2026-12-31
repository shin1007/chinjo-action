// /public-comment の一覧は JavaScript で描くので、JS を使わない読み手（検索エンジンを含む）には案件名が見えない。
// そこで、締切が近い募集の上位10件を、公開用の一覧（site/data/pubcom/open.json）から HTML に書き出しておく（JS が動けば、本物の一覧に置き換わって消える）。
// pubcom-db.js の exportAll が open.json を書くたびに呼ぶ。test/pubcom-static.test.js が、HTML が open.json と合っているかを確かめる。
const fs = require('fs');
const path = require('path');

const PAGE = path.join(__dirname, '..', '..', 'site', 'public-comment.html');
const START = '<!-- part:pubcom-static（scripts/intake/pubcom-static.js が書き込む。ここを直接直さない） -->';
const END = '<!-- /part:pubcom-static -->';
const TOP = 10;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jpDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${+m[2]}月${+m[3]}日` : d; };
const jpDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : d; };

const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// open：open.json の中身。確認日の3日後以降が締切で、元のページの URL があるものを、締切の近い順に10件
// （あと2日以内に終わるものは、公開されたころには締切を過ぎているので載せない）
function block(open) {
  const checked = open.checked;
  const from = addDays(checked, 3);
  const list = (open.items || []).filter((i) => i.deadline >= from && /^https?:\/\/\S+$/.test(i.url || '')).slice(0, TOP);
  if (!list.length) return `${START}\n${END}`;
  const lis = list.map((i) => `      <li><b>${jpDay(i.deadline)}まで</b>　${esc(i.org)}：<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a></li>`).join('\n');
  return [
    START,
    '  <section id="pcStatic" class="box" aria-labelledby="pcStaticH">',
    `    <h2 id="pcStaticH" class="pc-h">締切が近い募集（${jpDate(checked)}時点の上位${list.length}件）</h2>`,
    '    <ul>',
    lis,
    '    </ul>',
    '    <p class="hint-sm">JavaScript が使えると、この下に全件の一覧と絞り込みが出ます。</p>',
    '  </section>',
    END,
  ].join('\n');
}

const replace = (html, open) => html.replace(new RegExp(`${START.replace(/[()]/g, '\\$&')}[\\s\\S]*?${END}`), () => block(open));

function apply(open, file = PAGE) {
  const html = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const next = replace(html, open);
  if (next !== html) fs.writeFileSync(file, next);
  return next !== html;
}

module.exports = { block, replace, apply, PAGE, START, END };
