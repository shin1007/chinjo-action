// X のボットが、告知の予定（sns-queue.jsonl）のない平日に出す「陳情の項目の紹介」（型B）の元を作る。
// 設計：docs/SNSと広報/設計/SNS自動投稿の設計.md の「予定がない日の紹介」
//
//   node scripts/sns/sns-evergreen.js   … site/<テーマ>/easy/*.html と site/themes/<テーマ>/easy.js から
//                                      site/data/state/sns-evergreen.jsonl を作り直す
//
// 文に使うのは、サイトに載っている項目名（h1）と「この陳情が通ると」（easy.js の after）だけ。
// 文の形は scripts/sns/post-x.js の evergreenText で決める（周回ごとに書き出しを変える）。
// easy のページを足した・直したら、このスクリプトを動かす（npm test が直し漏れを見つける）。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { evergreenText, weightedLength, MAX_WEIGHT, EVERGREEN_VARIANTS } = require('./post-x.js');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'site', 'data', 'state', 'sns-evergreen.jsonl');
// テーマを交互に出すための順（男女平等・子どもを守る・日本人を守る・国民の健康・司法への参加・その他）
const THEMES = ['dansei', 'kodomo', 'nihonjin', 'kenko', 'shiho', 'sonota'];

function loadEasy(theme) {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'site', 'themes', theme, 'easy.js'), 'utf8'), ctx);
  return ctx.window.EASY || {};
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

function build() {
  const perTheme = THEMES.map((theme) => {
    const easy = loadEasy(theme);
    const dir = path.join(ROOT, 'site', theme, 'easy');
    // 自治体あて（l_）を先に：住んでいる自治体の議会に出しやすい
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort((a, b) => (a[0] === b[0] ? (a < b ? -1 : 1) : a[0] === 'l' ? -1 : 1));
    const items = [];
    for (const f of files) {
      const key = f.replace(/\.html$/, '');
      const html = fs.readFileSync(path.join(dir, f), 'utf8');
      const h1 = (html.match(/<h1[^>]*>([^<]+)<\/h1>/) || [])[1];
      const url = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
      if (!h1 || !url) continue;
      const item = { id: `eg-${theme}-${key}`, theme, scope: key.startsWith('l_') ? 'local' : 'national', title: decode(h1.trim()), after: ((easy[key] || {}).after || '').trim(), url };
      // 長すぎるときは「この陳情が通ると」を外す。それでも長ければ載せない
      const fits = (it) => EVERGREEN_VARIANTS.every((_, c) => weightedLength(evergreenText(it, c)) <= MAX_WEIGHT);
      if (!fits(item)) item.after = '';
      if (!fits(item)) { console.error(`長すぎるので外しました：${item.id}`); continue; }
      items.push(item);
    }
    return items;
  });
  // テーマを1つずつ交互に並べる
  const out = [];
  for (let i = 0; perTheme.some((t) => i < t.length); i++) for (const t of perTheme) if (i < t.length) out.push(t[i]);
  return out;
}

if (require.main === module) {
  const items = build();
  fs.writeFileSync(OUT, items.map((x) => JSON.stringify(x)).join('\n') + '\n');
  console.log(`site/data/state/sns-evergreen.jsonl：${items.length} 件（「この陳情が通ると」なし ${items.filter((x) => !x.after).length} 件）`);
}
module.exports = { build };
