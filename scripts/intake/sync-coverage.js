#!/usr/bin/env node
// 受け付け方のDBを直したあとに、/coverage と pref データなど、DBから作る出力をまとめて作り直す。
// `intake.js export` からも流れる（返事を反映したあと export を流せば、これも済む）。
//   node scripts/intake/sync-coverage.js
// 作り直すもの：site/data/coverage.json、site/coverage.html の「議員に届くと確かめられた議会」の数字、site/data/pref/*.js と council-mail.js、電話で聞く議会の一覧
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');

function syncReachNumbers() {
  const file = path.join(ROOT, 'site', 'coverage.html');
  const html = fs.readFileSync(file, 'utf8');
  // intake-reach.js は読み込んだときに DB を数えるので、毎回読み直す
  delete require.cache[require.resolve('./intake-reach.js')];
  const r = require('./intake-reach.js');
  const out = html
    .replace(/議員に届くと確かめられた議会：\d+</, `議員に届くと確かめられた議会：${r.reach}<`)
    .replace(/審査する\d+・配付や閲覧だけ\d+/, `審査する${r.review}・配付や閲覧だけ${r.distribute}`)
    .replace(/確かめたのは\d+で、残りの\d+は/, `確かめたのは${r.reachConfirmed}で、残りの${r.reach - r.reachConfirmed}は`);
  if (out !== html) fs.writeFileSync(file, out);
  return out !== html;
}

function run() {
  const { coverageText, COVERAGE_FILE } = require('./intake.js');
  fs.writeFileSync(COVERAGE_FILE, coverageText());
  const changed = syncReachNumbers();
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'data', 'split-pref-data.js')], { stdio: 'ignore' });
  require('./phone-list.js').run(false);
  console.log('作り直した：coverage.json・coverage.html の数字' + (changed ? '（変わった）' : '（そのまま）') + '・pref データ・電話の一覧');
}

module.exports = { run, syncReachNumbers };
if (require.main === module) run();
