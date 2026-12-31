#!/usr/bin/env node
// 陳情（議会）と要望（首長）の受け付け方のデータベースを扱う。
// データの本体は site/data/intake/chinjo.jsonl と yobo.jsonl（1行1自治体）。形は site/data/intake/README.md。
//
//   node scripts/intake/intake.js migrate [--force]  今ある mail.js・councils.js・request-pages.js などから作る（最初の1回だけ）
//   node scripts/intake/intake.js check              形を確かめる（npm test からも呼ぶ）
//   node scripts/intake/intake.js population         人口を municipality-populations.json で入れ直す
//   node scripts/intake/intake.js stats              どこまで埋まったかを数える
//   node scripts/intake/intake.js report             人が読む一覧表を docs/自治体と議会/調査/陳情・要望の受け付け方の一覧.md に書く
//   node scripts/intake/intake.js todo <page|mail|online|nonresident|yobo> [都道府県]  まだ調べていない自治体を人口の多い順に出す（手伝う人向け）
//   node scripts/intake/intake.js export             作成画面で使う site/data/intake.js と、おまかせの候補 site/data/omakase.js を書く（公式サイト・事務局の回答で確かめた値だけ）。このあと /coverage の数字・pref データ・電話で聞く議会の一覧も作り直す（sync-coverage.js）
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.join(ROOT, 'site', 'data');
const DIR = path.join(DATA, 'intake');
const FILES = { chinjo: path.join(DIR, 'chinjo.jsonl'), yobo: path.join(DIR, 'yobo.jsonl') };

const METHODS = ['hand', 'mail', 'email', 'form', 'fax'];
// 陳情：review 審査する／distribute 配付・閲覧だけ／as_request 審査せず要望書として扱う／chair_hold 審査せず「議長預かり」／chair_decides 審査するかどうかを議長が決める（住民以外の欄だけ）／accept 受け付けるが扱いは書いていない／no 受け付けない（受け取っても陳情として扱わず配付もしないものを含む）／unknown
// 要望：accept 受け付ける／no 受け付けない／unknown
const VALUES = {
  chinjo: new Set(['review', 'distribute', 'as_request', 'chair_hold', 'chair_decides', 'accept', 'no', 'unknown']),
  yobo: new Set(['accept', 'no', 'unknown']),
};
const ROUTES = new Set(['official_site', 'office_reply', 'user_tip', 'auto_extract']);
const CONFIDENCE = new Set(['confirmed', 'likely', 'unknown']);
const TRI = new Set(['yes', 'no', 'unknown']);
// handling.by：chair 議長／steering 議会運営委員会／members 議員（会派・各議員）／mixed 複数／other そのほか
const HANDLING_BY = new Set(['chair', 'steering', 'members', 'mixed', 'other']);

function loadWindow(files) {
  global.window = {};
  for (const f of files) require(path.join(DATA, f));
  return global.window;
}

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l, i) => {
    try { return JSON.parse(l); } catch (e) { throw new Error(`${path.basename(file)}:${i + 1} JSONとして読めない: ${e.message}`); }
  });
}

function writeJsonl(file, rows) {
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

function populations() {
  const p = require(path.join(DATA, 'municipality-populations.json'));
  return { asOf: p.asOf, get: (pref, key) => p.populations[`${pref}|${key === '@' ? '都道府県議会' : key}`] ?? null };
}

function blankMethods() {
  const m = {};
  for (const k of METHODS) m[k] = { resident: 'unknown', nonresident: 'unknown' };
  return m;
}

function baseRecord(pref, key, pop) {
  return {
    id: `${pref}/${key}`,
    pref,
    name: key === '@' ? pref : key,
    level: key === '@' ? 'pref' : 'municipality',
    population: pop.get(pref, key),
    population_as_of: pop.asOf,
    methods: blankMethods(),
  };
}

function readUnresolved() {
  const file = path.join(ROOT, 'docs', '自治体と議会', '調査', '郵送の扱いが不明な議会.csv');
  const out = {};
  if (!fs.existsSync(file)) return out;
  const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).slice(1);
  for (const l of lines) {
    const c = l.split(',');
    if (!c[0] || !c[0].startsWith('1')) continue;
    out[`${c[1]}|${c[2].replace(/議会$/, '')}`] = c[8] || '';
  }
  return out;
}

function migrate(force) {
  if (!force && (fs.existsSync(FILES.chinjo) || fs.existsSync(FILES.yobo))) {
    console.error('すでにあります。作り直すときは --force（手で足した分は消えます）');
    process.exit(1);
  }
  const w = loadWindow(['municipalities.js', 'mail.js', 'mail-policy.js', 'councils.js', 'request-pages.js']);
  const pop = populations();
  const unresolved = readUnresolved();
  const chinjo = [];
  const yobo = [];

  for (const pref of Object.keys(w.MUNICIPALITIES)) {
    for (const key of ['@', ...w.MUNICIPALITIES[pref]]) {
      const councilName = key === '@' ? `${pref}議会` : `${key}議会`;
      // ---- 陳情（議会）
      const c = { ...baseRecord(pref, key, pop), to: councilName, sources: [] };
      const mail = ((w.MAIL || {})[pref] || {})[key];
      if (mail) {
        const [kind, quote, url] = mail;
        const m = c.methods;
        // mail.js の ok は「郵送でも受け付ける」と書いてあっただけ。審査か配付か・住民以外の扱いは分からない（2026-12-01 に見直し）
        if (kind === 'ok') m.mail = { resident: 'accept', nonresident: 'unknown' };
        if (kind === 'outside') m.mail = { resident: 'review', nonresident: 'distribute' };
        if (kind === 'jisan') { m.mail = { resident: 'distribute', nonresident: 'distribute' }; m.hand.resident = 'review'; }
        if (kind === 'none') {
          m.mail = { resident: 'distribute', nonresident: 'distribute' };
          m.hand = { resident: 'distribute', nonresident: 'distribute' };
        }
        c.page_url = url;
        c.sources.push({ fields: ['methods.mail', 'methods.hand'], quote, url, checked_at: '2026-11-05', route: 'official_site', confidence: 'confirmed', from: `mail.js:${kind}` });
      }
      const pol = window.MailPolicy && window.MailPolicy.valid(((w.MAIL_POLICY || {})[pref] || {})[key]) ? w.MAIL_POLICY[pref][key] : null;
      if (pol) {
        c.methods.mail = { resident: pol.mail_resident === 'ok' ? 'review' : pol.mail_resident, nonresident: pol.mail_nonresident === 'ok' ? 'review' : pol.mail_nonresident };
        if (pol.hand_nonresident !== 'unknown') c.methods.hand.nonresident = pol.hand_nonresident === 'ok' ? 'review' : pol.hand_nonresident;
        c.sources.push({ fields: ['methods.mail', 'methods.hand'], quote: pol.source_quote, url: pol.source_url, checked_at: pol.verified_at, route: 'official_site', confidence: pol.confidence, from: 'mail-policy.js' });
      }
      const co = ((w.COUNCILS || {})[pref] || {})[key] || {};
      if (co.deadline) { c.deadline = co.deadline; c.sources.push({ fields: ['deadline'], quote: co.deadline, url: '', checked_at: '2026-11-04', route: 'auto_extract', confidence: 'likely', from: 'councils.js' }); }
      if (co.denshi) {
        if (c.methods.form.resident === 'unknown') c.methods.form = { resident: 'accept', nonresident: 'unknown' };
        c.sources.push({ fields: ['methods.form'], quote: '（案内ページに電子申請の記載あり）', url: '', checked_at: '2026-11-04', route: 'auto_extract', confidence: 'likely', from: 'councils.js' });
      }
      for (const [f, label] of [['yusoNote', 'methods.mail'], ['outsideNote', 'methods.mail']]) {
        if (co[f]) c.sources.push({ fields: [label], quote: co[f], url: '', checked_at: '2026-11-04', route: 'auto_extract', confidence: 'unknown', from: `councils.js:${f}` });
      }
      const ur = unresolved[`${pref}|${key === '@' ? pref : key}`];
      if (ur !== undefined && !mail) c.unresolved = ur || '調べたが判定できず';
      chinjo.push(c);

      // ---- 要望（首長）
      const y = { ...baseRecord(pref, key, pop), to: key === '@' ? `${pref}知事` : `${key}長`, sources: [] };
      for (const k of METHODS) y.methods[k] = { resident: 'unknown', nonresident: 'unknown' };
      const rp = (w.REQUEST_PAGES || {})[`${pref}/${key}`];
      if (rp) {
        y.page_url = rp[0];
        y.page_title = rp[1];
        y.sources.push({ fields: ['page_url'], quote: rp[1], url: rp[0], checked_at: '2026-11-11', route: 'auto_extract', confidence: 'likely', from: 'request-pages.js' });
      }
      yobo.push(y);
    }
  }
  fs.mkdirSync(DIR, { recursive: true });
  writeJsonl(FILES.chinjo, chinjo);
  writeJsonl(FILES.yobo, yobo);
  console.log(`陳情 ${chinjo.length} 件・要望 ${yobo.length} 件を書いた`);
}

function checkKind(kind) {
  const rows = readJsonl(FILES[kind]);
  const errs = [];
  const seen = new Set();
  rows.forEach((r, i) => {
    const at = `${kind}.jsonl:${i + 1}（${r.id}）`;
    if (!r.id || seen.has(r.id)) errs.push(`${at} id がないか重複`);
    seen.add(r.id);
    if (r.id !== `${r.pref}/${r.level === 'pref' ? '@' : r.name}`) errs.push(`${at} id と pref・name が合わない`);
    if (r.population !== null && !Number.isInteger(r.population)) errs.push(`${at} population が整数でない`);
    for (const m of METHODS) {
      const v = r.methods && r.methods[m];
      if (!v) { errs.push(`${at} methods.${m} がない`); continue; }
      for (const who of ['resident', 'nonresident']) if (!VALUES[kind].has(v[who])) errs.push(`${at} methods.${m}.${who} が「${v[who]}」`);
      // chair_decides（議長が決める）は住民以外の欄だけ。出典の原文に「議長」がなければ入れない（推測で入れない）
      if (v.resident === 'chair_decides') errs.push(`${at} methods.${m}.resident に chair_decides は使えない（住民の決め方は handling）`);
      if (v.nonresident === 'chair_decides' && !(r.sources || []).some((s) => (s.fields || []).includes(`methods.${m}.nonresident`) && /議長/.test(s.quote || ''))) errs.push(`${at} methods.${m}.nonresident が chair_decides なのに、「議長」と書いた出典（fields に methods.${m}.nonresident）がない`);
    }
    for (const f of ['anonymous_ok', 'name_published', 'statement', 'result_notice', 'reply']) {
      if (r[f] !== undefined && !TRI.has(r[f])) errs.push(`${at} ${f} が「${r[f]}」`);
    }
    // ref_copies：参考資料を添えるとき、公式案内が求めている部数（整数）。copies の文に、その数と条件が書いてあること
    if (r.ref_copies !== undefined && (!Number.isInteger(r.ref_copies) || r.ref_copies < 2 || !String(r.copies || '').normalize('NFKC').includes(String(r.ref_copies)))) errs.push(`${at} ref_copies が整数でないか、copies の文に書かれていない`);
    // conditions：事務局が課す特別な条件（文の配列）。ref_limit：参考資料の枚数などの決まり（文）
    if (r.conditions !== undefined && (!Array.isArray(r.conditions) || !r.conditions.length || r.conditions.some((c) => typeof c !== 'string' || !c.trim()))) errs.push(`${at} conditions が文の配列でない`);
    // email_addr：アドレスそのもの。mailto: のリンクから拾った文字参照（&#…;）や ?subject= を残さない
    if (r.email_addr !== undefined && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(r.email_addr)) errs.push(`${at} email_addr がメールアドレスでない（${String(r.email_addr).slice(0, 40)}）`);
    if (r.ref_limit !== undefined && (typeof r.ref_limit !== 'string' || !r.ref_limit.trim())) errs.push(`${at} ref_limit が文でない`);
    // handling：受理した陳情を、審査にするか配付だけにするかを案件ごとに決める議会の、決め方（methods は accept のまま）。by＝決める人、note＝返事の要点（文）
    if (r.handling !== undefined) {
      const h = r.handling;
      if (!h || typeof h !== 'object' || !HANDLING_BY.has(h.by) || typeof h.note !== 'string' || !h.note.trim()) errs.push(`${at} handling が { by: ${[...HANDLING_BY].join('|')}, note } でない`);
      // 郵送を受け付けない議会（no。持参だけ）は、持参の陳情の決め方として handling を持てる
      else if (r.methods.mail && !['accept', 'unknown', 'no'].includes(r.methods.mail.resident)) errs.push(`${at} handling があるのに methods.mail.resident が accept でない（決まっているなら review/distribute を入れる）`);
    }
    // forms：[{ url, kind: submit|inquiry, label? }]（scripts/intake/intake-forms.js）。form_url は 2026-12-03 に forms に移した
    // top_url：議会・自治体のトップページ（scripts/intake/intake-top.js）。開いて題名を確かめた根拠が要る
    if (r.top_url !== undefined && !/^https?:\/\//.test(r.top_url)) errs.push(`${at} top_url が URL でない`);
    if (r.top_url !== undefined && !(r.sources || []).some((s) => (s.fields || []).includes('top_url'))) errs.push(`${at} top_url に根拠（sources）がない`);
    if (r.form_url !== undefined) errs.push(`${at} form_url は使わない（forms に入れる）`);
    if (r.forms !== undefined && (!Array.isArray(r.forms) || !r.forms.length || r.forms.some((x) => !/^https?:\/\//.test(x.url || '') || !['submit', 'inquiry'].includes(x.kind)))) errs.push(`${at} forms が [{ url, kind: submit|inquiry }] でない`);
    if (Array.isArray(r.forms) && new Set(r.forms.map((x) => x.url)).size !== r.forms.length) errs.push(`${at} forms に同じ URL が2つある`);
    if (!Array.isArray(r.sources)) errs.push(`${at} sources がない`);
    else r.sources.forEach((s, j) => {
      if (!ROUTES.has(s.route)) errs.push(`${at} sources[${j}].route が「${s.route}」`);
      if (!CONFIDENCE.has(s.confidence)) errs.push(`${at} sources[${j}].confidence が「${s.confidence}」`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checked_at || '')) errs.push(`${at} sources[${j}].checked_at が日付でない`);
      if (s.route === 'official_site' && !s.url) errs.push(`${at} sources[${j}] 公式サイトなのに url がない`);
    });
    // 値が unknown 以外なのに根拠がないものは不可
    const known = METHODS.some((m) => r.methods && r.methods[m] && (r.methods[m].resident !== 'unknown' || r.methods[m].nonresident !== 'unknown'));
    if (known && !(r.sources || []).some((s) => (s.fields || []).some((f) => f.startsWith('methods')))) errs.push(`${at} 出し方の値に根拠（sources）がない`);
  });
  return { rows, errs };
}

function check() {
  let bad = 0;
  for (const kind of ['chinjo', 'yobo']) {
    const { rows, errs } = checkKind(kind);
    errs.slice(0, 50).forEach((e) => console.error(e));
    bad += errs.length;
    if (!errs.length) console.log(`${kind}: ${rows.length} 件 OK`);
  }
  if (bad) process.exit(1);
}

function population() {
  const pop = populations();
  for (const kind of ['chinjo', 'yobo']) {
    const rows = readJsonl(FILES[kind]);
    for (const r of rows) {
      r.population = pop.get(r.pref, r.level === 'pref' ? '@' : r.name);
      r.population_as_of = pop.asOf;
    }
    writeJsonl(FILES[kind], rows);
  }
  console.log(`人口を ${pop.asOf} 時点に入れ直した`);
}

function stats() {
  for (const kind of ['chinjo', 'yobo']) {
    const rows = readJsonl(FILES[kind]);
    console.log(`\n## ${kind}（${rows.length} 件）`);
    for (const m of METHODS) {
      const c = {};
      for (const r of rows) { const v = r.methods[m]; const k = `${v.resident}/${v.nonresident}`; c[k] = (c[k] || 0) + 1; }
      console.log(m.padEnd(6), Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join('  '));
    }
    const routes = {};
    for (const r of rows) for (const s of r.sources) routes[s.route] = (routes[s.route] || 0) + 1;
    console.log('根拠の経路', routes, '判定できず', rows.filter((r) => r.unresolved).length);
    // 確かめ直しの目安：公式サイト・事務局の回答で確かめた日のうち、いちばん新しい日から3か月を過ぎた行（古い順に確かめ直す）
    const limit = new Date(); limit.setMonth(limit.getMonth() - 3);
    const cut = limit.toISOString().slice(0, 10);
    const last = (r) => r.sources.filter((x) => SURE.has(x.route) && x.checked_at).map((x) => x.checked_at).sort().pop();
    const old = rows.map((r) => [r, last(r)]).filter(([, d]) => d && d < cut).sort((a, b) => a[1].localeCompare(b[1]));
    console.log(`確かめてから3か月を過ぎた行（${cut} より前）`, old.length, old.slice(0, 10).map(([r, d]) => `${r.id}(${d})`).join(' '));
  }
}

// 作成画面に出すのは、確かめた日が分かる値だけ。公式サイト・事務局の回答を優先し、なければ公式ページから機械で読み取った値を
// 「自動で読み取り」と分かる形で出す（auto に項目名を入れる）。利用者からの情報（user_tip）は出さない
const SURE = new Set(['official_site', 'office_reply']);
const EXPORT_FIELDS = {
  chinjo: ['page_url', 'forms', 'email_addr', 'deadline', 'sessions', 'copies', 'ref_copies', 'ref_limit', 'conditions', 'format', 'format_url', 'format_title', 'name_published', 'statement', 'result_notice', 'handling'],
  yobo: ['page_url', 'forms', 'email_addr', 'reply', 'anonymous_ok', 'pubcom_url', 'mail_to', 'mail_zip', 'mail_address', 'eligible'],
};
const newest = (list) => list.sort((x, y) => (y.checked_at || '').localeCompare(x.checked_at || ''))[0];
function sourceFor(r, field) {
  const hit = r.sources.filter((s) => s.checked_at && s.fields.some((f) => f === field || f.startsWith(field + '.')));
  const sure = newest(hit.filter((s) => SURE.has(s.route)));
  if (sure) return { s: sure, auto: false };
  const auto = newest(hit.filter((s) => s.route === 'auto_extract'));
  return auto ? { s: auto, auto: true } : null;
}
function exportData() {
  const out = {};
  for (const kind of ['chinjo', 'yobo']) {
    out[kind] = {};
    for (const r of readJsonl(FILES[kind])) {
      const e = {};
      const auto = [];
      let at = '';
      // 出した値のうち、いちばん古い確認日を at にする（古くなったら確かめ直してもらうため）
      const use = (f, v, hit) => {
        e[f] = v;
        if (hit.auto) auto.push(f);
        if (!at || hit.s.checked_at < at) at = hit.s.checked_at;
      };
      for (const f of EXPORT_FIELDS[kind]) {
        let v = r[f];
        // フォームは、陳情・要望そのものを出せるもの（submit）だけを出す。質問用（inquiry）は運営側だけで使う
        if (f === 'forms') v = (v || []).filter((x) => x.kind === 'submit').map((x) => (x.label ? { url: x.url, label: x.label } : { url: x.url }));
        if (!v || v === 'unknown' || (Array.isArray(v) && !v.length)) continue;
        // 案内ページの URL は根拠の出どころそのものなので、根拠の欄がなくても出す
        const urlSrc = r.sources.find((x) => SURE.has(x.route) && x.url === v && x.checked_at);
        const hit = sourceFor(r, f) || (f === 'page_url' && urlSrc ? { s: urlSrc, auto: false } : null);
        // handling は、作成画面で出どころ（公式案内か事務局の回答か）と確認日を添えて出す
        if (hit) use(f, f === 'handling' ? { ...v, ...(hit.s.route === 'official_site' ? { official: true } : {}), at: hit.s.checked_at } : v, hit);
      }
      // 郵送の扱いも出す（陳情は mail.js・mail-policy.js にない議会のときだけ作成画面で使う）
      for (const m of ['hand', 'email', 'form', 'fax', 'mail']) {
        const hit = sourceFor(r, `methods.${m}`);
        const v = r.methods[m];
        if (hit && (v.resident !== 'unknown' || v.nonresident !== 'unknown')) use(m, [v.resident, v.nonresident], hit);
      }
      // 宛先の URL・アドレスは、その出し方で受け付けると分かったときだけ出す（問い合わせ用の窓口のことがあるため）
      const ok = (m) => (e[m] || []).some((x) => x === 'accept' || x === 'review');
      if (!ok('form')) delete e.forms;
      if (!ok('email')) delete e.email_addr;
      const left = auto.filter((f) => f in e);
      if (Object.keys(e).length) out[kind][r.id] = { ...e, ...(left.length ? { auto: left } : {}), at };
    }
  }
  // unk：調べたが記載がなかった（不明）の印。c＝陳情、y＝要望。t＝陳情の専用ページが未確認なだけ（不明ではなく未確認）。
  // 印がなく、確かめた値もない自治体は「まだ調べていない（未確認）」。トップの地域の表示（site/js/top-region.js）が言い分けに使う
  out.unk = {};
  const yo = new Map(readJsonl(FILES.yobo).map((r) => [r.id, r]));
  for (const r of readJsonl(FILES.chinjo)) {
    const y = yo.get(r.id);
    const n = (r.unresolved ? 'c' : r.top_url_note ? 't' : '') + (y && y.unresolved ? 'y' : '');
    if (n) out.unk[r.id] = n;
  }
  return out;
}
function exportText() {
  return '// node scripts/intake/intake.js export で site/data/intake/*.jsonl から作る。手で直さない\n'
    + '// 確かめた日が分かる値だけ。auto は公式ページから機械で読み取っただけの項目。at はいちばん古い確認日\n'
    + `window.INTAKE = ${JSON.stringify(exportData())};\n`;
}

// おまかせ（/omakase）の議会の候補。住民以外の郵送を受け付ける（審査する・受け付ける・議員に配付する）と、公式サイトか議会事務局の回答で
// 確かめた議会（機械で読み取っただけの値は使わない）。おまかせの利用者はほとんどの議会で住民以外なので、住民以外の扱いで決める。
// 配付だけの議会は人口の多い議会に多く、人口順だけで選ぶと審査される議会が入らないので、
// 「審査される・受け付ける（review・accept）」と「議員に配付だけ（distribute）」に分け、それぞれ人口の多い順に上位 OMAKASE_TOP。
// くじでは、審査される側から OMAKASE_PICK.review、配付だけの側から OMAKASE_PICK.distribute 議会を選ぶ（site/js/omakase.js）
const OMAKASE_FILE = path.join(DATA, 'omakase.js');
const OMAKASE_TOP = 20;
const MAIL_OK = new Set(['review', 'accept', 'distribute']);
const omakaseGroup = (v) => (v === 'distribute' ? 'distribute' : 'review');
function omakaseData() {
  const rows = [];
  for (const r of readJsonl(FILES.chinjo)) {
    const m = r.methods.mail;
    if (!MAIL_OK.has(m.nonresident) || !r.population) continue;
    const hit = sourceFor(r, 'methods.mail');
    if (!hit || hit.auto) continue;
    const [pref, key] = r.id.split('/');
    rows.push({ pref, key, pop: r.population, mail: [m.resident, m.nonresident], quote: hit.s.quote || '', url: hit.s.url || r.page_url || '', route: hit.s.route, at: hit.s.checked_at });
  }
  rows.sort((a, b) => b.pop - a.pop);
  const groups = {};
  const total = {};
  for (const g of ['review', 'distribute']) {
    const list = rows.filter((r) => omakaseGroup(r.mail[1]) === g);
    total[g] = list.length;
    groups[g] = list.slice(0, OMAKASE_TOP);
  }
  return { population_as_of: readJsonl(FILES.chinjo)[0].population_as_of, total, pick: { review: 1, distribute: 2 }, groups };
}
function omakaseText() {
  return '// node scripts/intake/intake.js export で site/data/intake/chinjo.jsonl から作る。手で直さない\n'
    + '// おまかせ（/omakase）の議会の候補：住民以外の郵送を受け付けると確かめた議会を、審査される・受け付ける（review）と議員に配付だけ（distribute）に分け、\n'
    + '// それぞれ人口の多い順に上位。pick はくじでそれぞれから選ぶ数、total は条件に合う議会の数\n'
    + `window.OMAKASE = ${JSON.stringify(omakaseData())};\n`;
}

// まだ調べていない自治体を、人口の多い順に出す。CONTRIBUTING.md・GitHub の good first issue から使う
const TODO = {
  page: ['chinjo', (r) => !r.page_url, '陳情の案内ページ（page_url）がない'],
  mail: ['chinjo', (r) => r.methods.mail.resident === 'unknown' || r.methods.mail.nonresident === 'unknown', '郵送で出した陳情を審査するかが分からない'],
  online: ['chinjo', (r) => ['email', 'form'].every((m) => r.methods[m].resident === 'unknown'), 'メール・電子申請で出せるかが分からない'],
  nonresident: ['chinjo', (r) => !r.nonresident_rule && r.anyone_can_submit !== 'yes' && Object.values(r.methods).every((m) => m.nonresident === 'unknown'), '住民以外の陳情の扱いが分からない'],
  yobo: ['yobo', (r) => Object.values(r.methods).every((m) => m.resident === 'unknown'), '首長あての要望の出し方が分からない'],
};
function todo(topic, pref) {
  const t = TODO[topic];
  if (!t) { console.error('使い方: node scripts/intake/intake.js todo ' + Object.keys(TODO).join('|') + ' [都道府県]'); process.exit(1); }
  const rows = readJsonl(FILES[t[0]]).filter((r) => (!pref || r.pref === pref) && t[1](r))
    .sort((a, b) => (b.population || 0) - (a.population || 0));
  console.log(`# ${t[2]}（${pref || '全国'}、${rows.length} 件、人口の多い順）`);
  for (const r of rows) console.log([r.id, r.population || '', r.page_url || ''].join('	'));
}
const EXPORT_FILE = path.join(DATA, 'intake.js');

// 人口カバー率（/coverage）。出し方（持参・郵送・メール・電子申請・FAX）のどれかを公式サイト・事務局の回答で確かめた自治体を
// 「わかる」、案内ページだけ見つかっている自治体を「案内だけ」と数える。パブリックコメントは一覧のページが見つかっているか
const COVERAGE_FILE = path.join(DATA, 'coverage.json');
function level(r) {
  const known = METHODS.some((m) => r.methods[m].resident !== 'unknown' || r.methods[m].nonresident !== 'unknown');
  const sure = r.sources.some((s) => SURE.has(s.route) && s.fields.some((f) => f.startsWith('methods.')));
  if (known && sure) return 2;
  return r.page_url ? 1 : 0;
}
function coverageData() {
  const ch = readJsonl(FILES.chinjo);
  const yo = new Map(readJsonl(FILES.yobo).map((r) => [r.id, r]));
  const rows = ch.map((r) => {
    const y = yo.get(r.id);
    return { id: r.id, pref: r.pref, name: r.name, level: r.level, pop: r.population || 0,
      c: level(r), y: y ? level(y) : 0, p: y && y.pubcom_url ? 1 : 0,
      // 調べたが記載がなかった（不明）。c：判定できなかった理由か専用ページなしの記録がある、y：判定できなかった理由がある
      n: (r.unresolved || r.top_url_note ? 'c' : '') + (y && y.unresolved ? 'y' : '') };
  });
  const sum = (list, k, min) => {
    const total = list.reduce((a, r) => a + r.pop, 0);
    const hit = list.filter((r) => r[k] >= min);
    return { n: hit.length, of: list.length, pop: hit.reduce((a, r) => a + r.pop, 0), total };
  };
  const by = (lv) => rows.filter((r) => r.level === lv);
  // 出し方の項目ごとの件数（「出し方までわかる」はどれか1つでも確かめた数なので、郵送・フォーム・回答は別に数える）。
  // 公式サイトか事務局の回答（SURE）で確かめた値だけ数える
  const yoMap = yo;
  // 出典は、数える項目そのものを確かめたものだけを見る（別の項目だけを確かめた出典では数えない）
  const sureOf = (r, field) => !!r && r.sources.some((s) => SURE.has(s.route) && s.fields.some((f) => f === field || f.startsWith(field + '.')));
  const mk = (m) => (r) => sureOf(r, `methods.${m}`) && (r.methods[m].resident !== 'unknown' || r.methods[m].nonresident !== 'unknown');
  const ans = (field) => (r) => sureOf(r, field) && ['yes', 'no'].includes(r[field]);
  const DETAIL = {
    chinjo: { mail: mk('mail'), form: mk('form'), reply: ans('result_notice') },
    yobo: { mail: mk('mail'), form: mk('form'), reply: ans('reply') },
  };
  const detail = {};
  for (const lv of ['pref', 'municipality']) {
    detail[lv] = {};
    for (const kind of ['chinjo', 'yobo']) {
      detail[lv][kind] = {};
      const list = ch.filter((r) => (lv === 'pref' ? r.level === 'pref' : r.level === 'municipality'));
      const total = list.reduce((a, r) => a + (r.population || 0), 0);
      for (const [k, fn] of Object.entries(DETAIL[kind])) {
        const hit = list.filter((r) => fn(kind === 'chinjo' ? r : yoMap.get(r.id)));
        detail[lv][kind][k] = { n: hit.length, of: list.length, pop: hit.reduce((a, r) => a + (r.population || 0), 0), total };
      }
    }
  }
  const kinds = {};
  for (const lv of ['pref', 'municipality']) {
    kinds[lv] = {
      chinjo: { known: sum(by(lv), 'c', 2), page: sum(by(lv), 'c', 1) },
      yobo: { known: sum(by(lv), 'y', 2), page: sum(by(lv), 'y', 1) },
      pubcom: { page: sum(by(lv), 'p', 1) },
    };
  }
  const dates = [...ch, ...yo.values()].flatMap((r) => r.sources.map((s) => s.checked_at || '')).sort();
  return { asOf: dates[dates.length - 1], population_as_of: ch[0].population_as_of, kinds, detail,
    prefs: ch.filter((r) => r.level === 'pref').map((r) => r.pref),
    // 人口の多い順。c・y は 0 なし／1 案内だけ／2 出し方まで、p は 0/1。
    // 末尾は「調べたが記載がなかった（不明）」の印（c・y）。c・y・p が足りないのに印がなければ、まだ調べていない（未確認）
    rows: rows.sort((a, b) => b.pop - a.pop).map(({ id, pop, c, y, p, n }) => [id, pop, c, y, p, n]) };
}
const coverageText = () => JSON.stringify(coverageData()) + '\n';
// /public-comment が、地域ごとに「意見募集のページを把握しているか」を出すための、把握できていない市区町村の一覧
const PUBCOM_PAGES_FILE = path.join(DATA, 'pubcom', 'unlisted.json');
function unlistedText() {
  const c = coverageData();
  return JSON.stringify({ checked: c.asOf, unlisted: c.rows.filter((r) => !r[4] && !r[0].endsWith('/@')).map((r) => r[0]) }) + '\n';
}

module.exports = { checkKind, METHODS, FILES, exportText, EXPORT_FILE, omakaseText, OMAKASE_FILE, coverageText, COVERAGE_FILE, unlistedText, PUBCOM_PAGES_FILE };

if (require.main === module) {
  const [cmd, opt] = process.argv.slice(2);
  if (cmd === 'migrate') migrate(opt === '--force');
  else if (cmd === 'check') check();
  else if (cmd === 'population') population();
  else if (cmd === 'stats') stats();
  else if (cmd === 'report') require('./intake-report.js')();
  else if (cmd === 'todo') todo(opt, process.argv[4]);
  else if (cmd === 'export') { fs.writeFileSync(EXPORT_FILE, exportText()); fs.writeFileSync(OMAKASE_FILE, omakaseText()); console.log('書いた', path.relative(ROOT, EXPORT_FILE), path.relative(ROOT, OMAKASE_FILE)); require('./sync-coverage.js').run(); try { process.stdout.write(require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'data', 'tel-list.js')], { stdio: ['ignore', 'pipe', 'ignore'] })); } catch { /* 元のフォルダに確認リストがなければ何もしない */ } }
  else if (cmd === 'coverage') { fs.writeFileSync(COVERAGE_FILE, coverageText()); console.log('書いた', path.relative(ROOT, COVERAGE_FILE)); }
  else { console.error('使い方: node scripts/intake/intake.js migrate|check|population|stats|report|todo|export|coverage'); process.exit(1); }
}
