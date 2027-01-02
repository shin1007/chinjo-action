// 定例会の月を探す2つのスクリプト（intake-sessions-schedule.js・intake-sessions-reiki.js）が同じ定義を別々に持っていたものを1か所にまとめた。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const today = () => new Date().toISOString().slice(0, 10);
// site/data/sites.js の window.SITES（議会・自治体の公式サイトの一覧）。読めなければ空
const SITES = (() => {
  const ctx = { window: {} };
  try { vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'site', 'data', 'sites.js'), 'utf8'), ctx); } catch { /* なし */ }
  return ctx.window.SITES || ctx.SITES || {};
})();
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

module.exports = { today, SITES, hostOf };
