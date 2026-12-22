// 議会・自治体に出し方を問い合わせて、まだ回答が受け付け方の DB に入っていない自治体の一覧（site/data/asked.js）を作る。
//   window.ASKED   … 陳情（議会事務局に質問済み・回答待ち）。作成画面の議会の表の「回答待ち」と /coverage が使う
//   window.ASKED_Y … 要望（首長・担当課に質問済み・回答待ち）。/coverage が使う
// 元の記録（docs/非公開/自治体と議会/ の 問い合わせの台帳.tsv・問い合わせメールの送信記録.tsv・フォーム送信記録.tsv）は公開しないので、id だけを書き出す。
// 元の記録のある場所は、環境変数 ASKED_DIR で変えられる。
//   node scripts/data/asked.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const DIR = process.env.ASKED_DIR || path.join(ROOT, 'docs', '非公開', '自治体と議会');
const OUT = path.join(ROOT, 'site', 'data', 'asked.js');
const LEDGER = path.join(DIR, '問い合わせの台帳.tsv');
if (!fs.existsSync(LEDGER)) { console.log('台帳がないので作り直しません（運営者の PC でだけ動きます）'); process.exit(0); }
const tsv = (f) => (fs.existsSync(path.join(DIR, f)) ? fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).map((l) => l.split('\t')) : []);
const answered = (f) => new Set(fs.readFileSync(path.join(ROOT, 'site', 'data', 'intake', f), 'utf8').split('\n').filter(Boolean)
  .map((l) => JSON.parse(l)).filter((r) => (r.sources || []).some((s) => s.route === 'office_reply')).map((r) => r.id));
const ansC = answered('chinjo.jsonl');
const ansY = answered('yobo.jsonl');

const c = new Set(); const y = new Set();
// 台帳（陳情）：状態が「送った」
for (const r of tsv('問い合わせの台帳.tsv')) if (r[0] && /^送った/.test(r[4] || '')) c.add(r[0]);
// メールの送信記録：番号・自治体・宛先・件名・送った日・返事。件名に「陳情」「要望」があれば、その種類を質問した。
// 返事が「回答あり」「不達」で始まるものは、回答待ちに数えない
for (const r of tsv('問い合わせメールの送信記録.tsv')) {
  const [, id, , subj = '', sent = '', reply = ''] = r;
  if (!id || !/^\d{4}-/.test(sent) || /^(回答あり|不達)/.test(reply)) continue;
  if (/陳情/.test(subj)) c.add(id);
  if (/要望/.test(subj)) y.add(id);
}
// フォームの送信記録：番号・自治体・フォームURL・送った日時・管理番号・回答欄・メモ。メモに「要望質問あり」とあれば要望も質問した（「送らず」「未送信」を除く）
for (const r of tsv('フォーム送信記録.tsv')) {
  const [, id, , sent = '', , , memo = ''] = r;
  if (!id || !/^\d{4}-/.test(sent) || /送らず|未送信/.test(memo)) continue;
  if (/要望質問あり/.test(memo)) y.add(id);
}
const list = (set, ans) => [...set].filter((id) => !ans.has(id)).sort();
const ids = list(c, ansC); const idsY = list(y, ansY);
fs.writeFileSync(OUT, `// 自動で作ったファイル（node scripts/data/asked.js）。手で直さない\n// 議会・自治体に出し方を問い合わせ、回答を待っているところ（${new Date().toISOString().slice(0, 10)} 時点）。ASKED＝陳情（議会事務局）、ASKED_Y＝要望（首長・担当課）\nwindow.ASKED = ${JSON.stringify(ids)};\nwindow.ASKED_Y = ${JSON.stringify(idsY)};\n`);
console.log(`回答待ち 陳情 ${ids.length} 議会・要望 ${idsY.length} 自治体を書いた`);
