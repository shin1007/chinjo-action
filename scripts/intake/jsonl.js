// JSONL（1行1件の JSON）を読み書きする共通の関数。読むときはファイルがなければ空の配列を返し、改行は CRLF でも読める。
// intake-fill.js・intake-nonresident.js・intake-reach.js・intake-top.js・phone.js・kaito-build.js・kaito-result.js が同じ1行を別々に持っていたものを1か所にまとめた。
const fs = require('fs');

function readJsonl(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)) : [];
}

function writeJsonl(file, rows) {
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

module.exports = { readJsonl, writeJsonl };
