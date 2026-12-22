// サイトの HTML が読む CSS・JS（/css/*.css・/js/*.js）の URL に、中身の指紋（?v=...）を付ける。
// CSS・JS は max-age=1時間 + stale-while-revalidate=7日 で配るので、HTML だけ新しく CSS・JS が古いままの組み合わせで開かれることがある
// （2026-12-20：古い JS が途中で止まった。2026-12-22：古い CSS が残り、/coverage の表の文字寄せが違って見えた）。
// 指紋は中身から決まるので、CSS・JS を直すと URL が変わり、古いキャッシュは使われない。直さなければ URL は変わらない。
// 対象：site/ の全 HTML と templates/ の HTML（pages.js・easy.js・refs.js は、これらを元にページを作る）。
// CSS・JS を直したら、このスクリプトを実行する（npm test の test/pubcom-list.test.js が付け忘れを見つける）。
//   node scripts/tools/asset-version.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const hash = (src) => crypto.createHash('sha1').update(fs.readFileSync(path.join(SITE, src))).digest('hex').slice(0, 8);

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(p);
  return e.name.endsWith('.html') ? [p] : [];
});
const files = () => [...walk(SITE), ...walk(path.join(ROOT, 'templates'))];

// 郵送の案内の画像（差し替えたときに古い絵がキャッシュに残らないよう、CSS・JS と同じく指紋を付ける）
const IMG = '/img/(?:mochimono\\.png|mail-howto(?:-tall)?\\.gif|print-sample\\.png)';
// 自治体の一覧など、めったに変わらないデータ（変わると URL も変わる）。asked.js・council-mail.js のように毎日のように書き換わるデータには付けない
// （付けると、書き換えのたびに全ページの HTML が変わり、同時に作業するセッションの間で衝突する。それらは /data/ の max-age=5分 で配る）
const DATA = '/data/(?:municipalities|muni-codes|prefs)\\.js';
const RE = new RegExp(`\\b(href|src)="(\\/(?:css|js)\\/[^"?#]+\\.(?:css|js)|${DATA}|${IMG})(?:\\?v=[0-9a-f]+)?"`, 'g');
const apply = (html) => html.replace(RE, (m, attr, src) => (fs.existsSync(path.join(SITE, src)) ? `${attr}="${src}?v=${hash(src)}"` : m));
// howto.js の中の GIF の参照（'/img/mail-howto.gif' のような文字列）。HTML の script の指紋は JS の中身から決まるので、HTML より先に直す
const JS_RE = new RegExp(`'(${IMG})(?:\\?v=[0-9a-f]+)?'`, 'g');
const applyJs = (js) => js.replace(JS_RE, (m, src) => (fs.existsSync(path.join(SITE, src)) ? `'${src}?v=${hash(src)}'` : m));
const JS_FILES = [path.join(SITE, 'js', 'howto.js')];

if (require.main === module) {
  for (const f of JS_FILES) {
    const before = fs.readFileSync(f, 'utf8');
    const after = applyJs(before);
    if (after !== before) { fs.writeFileSync(f, after); console.log(`更新: ${path.relative(ROOT, f)}`); }
  }
  for (const f of files()) {
    const before = fs.readFileSync(f, 'utf8');
    const after = apply(before);
    if (after !== before) { fs.writeFileSync(f, after); console.log(`更新: ${path.relative(ROOT, f)}`); }
  }
}
module.exports = { files, hash, apply, applyJs, JS_FILES };
