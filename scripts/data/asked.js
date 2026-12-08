// 議会事務局に陳情の出し方を問い合わせて、まだ回答が受け付け方の DB に入っていない議会の一覧（site/data/asked.js）を作る。
// 作成画面の議会の表で「回答待ち」と出すのに使う。元の台帳（docs/非公開/自治体と議会/問い合わせの台帳.tsv）は公開しないので、id だけを書き出す。
//   node scripts/data/asked.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const LEDGER = path.join(ROOT, 'docs', '非公開', '自治体と議会', '問い合わせの台帳.tsv');
const OUT = path.join(ROOT, 'site', 'data', 'asked.js');
if (!fs.existsSync(LEDGER)) { console.log('台帳がないので作り直しません（運営者の PC でだけ動きます）'); process.exit(0); }
const answered = new Set(fs.readFileSync(path.join(ROOT, 'site', 'data', 'intake', 'chinjo.jsonl'), 'utf8').split('\n').filter(Boolean)
  .map((l) => JSON.parse(l)).filter((r) => (r.sources || []).some((s) => s.route === 'office_reply')).map((r) => r.id));
const ids = fs.readFileSync(LEDGER, 'utf8').split(/\r?\n/).slice(1).map((l) => l.split('\t'))
  .filter((c) => c[0] && /^送った/.test(c[4] || '') && !answered.has(c[0])).map((c) => c[0]);
const uniq = [...new Set(ids)].sort();
fs.writeFileSync(OUT, `// 自動で作ったファイル（node scripts/data/asked.js）。手で直さない\n// 陳情の出し方を議会事務局に問い合わせ、回答を待っている議会（${new Date().toISOString().slice(0, 10)} 時点）\nwindow.ASKED = ${JSON.stringify(uniq)};\n`);
console.log(`回答待ち ${uniq.length} 議会を書いた`);
