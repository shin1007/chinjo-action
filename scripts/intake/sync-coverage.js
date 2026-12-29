#!/usr/bin/env node
// 受け付け方のDBを直したあとに、/coverage と pref データなど、DBから作る出力をまとめて作り直す。
// `intake.js export` からも流れる（返事を反映したあと export を流せば、これも済む）。
//   node scripts/intake/sync-coverage.js
// 作り直すもの：site/data/coverage.json・site/data/pubcom/unlisted.json、site/data/pref/*.js と council-mail.js、電話で聞く議会の一覧
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');

function run() {
  const { coverageText, COVERAGE_FILE, unlistedText, PUBCOM_PAGES_FILE } = require('./intake.js');
  fs.writeFileSync(COVERAGE_FILE, coverageText());
  fs.writeFileSync(PUBCOM_PAGES_FILE, unlistedText());
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'data', 'split-pref-data.js')], { stdio: 'ignore' });
  require('./phone-list.js').run(false);
  console.log('作り直した：coverage.json・pref データ・電話の一覧');
}

module.exports = { run };
if (require.main === module) run();
