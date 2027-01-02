// 定例会の月を探すスクリプト（intake-sessions.js・intake-sessions-schedule.js・intake-sessions-reiki.js）が同じ定義を別々に持っていたものを1か所にまとめた。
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

// 全角数字を半角に、漢数字（年◯回の◯）を数に
const half = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const KAN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

module.exports = { today, SITES, hostOf, half, KAN };
