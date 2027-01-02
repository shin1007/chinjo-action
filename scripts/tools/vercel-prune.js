// Vercel のビルドで、サイトから読まれない「元データ」を公開物（site/）から外す。
// 元データ（intake の本体・kaito/pubcom の台帳・state の記録）は Git に残る。サイトが読むのは intake.js・kaito.js・pubcom/open.json などの書き出し物。
// 使い方：node scripts/tools/vercel-prune.js        … 消す一覧と容量を見せるだけ
//         node scripts/tools/vercel-prune.js --apply … 実際に消す（vercel.json の buildCommand が使う）
// 既存の URL は変えない：消すのは site/js・*.html・api から一度も読まれていないファイルだけ（test/vercel-prune.test.js が確かめる）。
const fs = require('fs');
const path = require('path');

const SITE = path.join(__dirname, '../../site');
// 公開しないファイル・フォルダ（site/ からの相対）。api/local-public-comments.js が読む data/state/pubcom-open.json は残す。
const PRUNE = [
  'data/intake',
  'data/kaito/items.jsonl', 'data/kaito/lists.jsonl', 'data/kaito/result-review.jsonl', 'data/kaito/result.jsonl', 'data/kaito/review.jsonl', 'data/kaito/README.md',
  'data/pubcom/items.jsonl',
  'data/state/archive-index.json', 'data/state/pubcom-news-seen.json', 'data/state/pubcom-seen.json',
  'data/state/sns-evergreen.jsonl', 'data/state/sns-posted.jsonl', 'data/state/sns-queue.jsonl', 'data/state/source-index.json',
];
const KEEP = ['data/state/pubcom-open.json'];

const size = (p) => { const s = fs.statSync(p); return s.isDirectory() ? fs.readdirSync(p).reduce((a, f) => a + size(path.join(p, f)), 0) : s.size; };

function run(apply) {
  let total = 0; const out = [];
  for (const rel of PRUNE) {
    const p = path.join(SITE, rel);
    if (!fs.existsSync(p)) continue;
    const n = size(p); total += n; out.push({ rel, n });
    if (apply) fs.rmSync(p, { recursive: true, force: true });
  }
  return { out, total };
}

if (require.main === module) {
  const { out, total } = run(process.argv.includes('--apply'));
  for (const { rel, n } of out) console.log(`${(n / 1024).toFixed(0).padStart(7)} KB  ${rel}`);
  console.log(`計 ${(total / 1048576).toFixed(1)} MB${process.argv.includes('--apply') ? ' を公開物から外した' : '（--apply で消す）'}`);
}
module.exports = { PRUNE, KEEP, SITE };
