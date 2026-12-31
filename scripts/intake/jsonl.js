// JSONL（1行1件の JSON）を読み書きする共通の関数。読むときはファイルがなければ空の配列を返し、改行は CRLF でも読める。
// intake-fill.js・intake-nonresident.js・intake-reach.js・intake-top.js・intake.js・post-x.js・phone.js・kaito-build.js・kaito-result.js が同じ1行を別々に持っていたものを1か所にまとめた。
const fs = require('fs');
const path = require('path');

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l, i) => ({ l: l.trim(), i: i + 1 })).filter((x) => x.l).map((x) => {
    try { return JSON.parse(x.l); } catch (e) { throw new Error(`${path.basename(file)} の${x.i}行目が JSON ではありません: ${e.message}`); }
  });
}

function writeJsonl(file, rows) {
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

module.exports = { readJsonl, writeJsonl };
