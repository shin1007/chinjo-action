// JSONL（1行1件の JSON）を読む共通の関数。ファイルがなければ空の配列を返す。
// kaito-build.js と kaito-result.js が同じ1行を別々に持っていたものを1か所にまとめた。
const fs = require('fs');

function readJsonl(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}

module.exports = { readJsonl };
