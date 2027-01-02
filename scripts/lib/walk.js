// フォルダの中のファイルを再帰で集める（あちこちに同じ walk があったので1つにまとめた）。
// listFiles(dir, { match: /\.html$/, skipDirs: ['vendor'] }) → ファイルのパスの配列
const fs = require('fs');
const path = require('path');

function listFiles(dir, { match = () => true, skipDirs = [] } = {}) {
  const ok = match instanceof RegExp ? (name) => match.test(name) : match;
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return skipDirs.includes(e.name) ? [] : listFiles(p, { match, skipDirs });
    return ok(e.name) ? [p] : [];
  });
}

module.exports = { listFiles };
