#!/usr/bin/env node
// 集めた「寄せられた意見と回答」（site/data/kaito/items.jsonl）のうち、
// 題名から「施策に反映した」と推し量ったものと、項目に関係のあるものについて、回答のページの本文を開き、
// 回答の部分の文から結果を判定し直す（#726）。
//   node scripts/intake/kaito-result.js --fetch [--refetch] [--all]
//   node scripts/intake/kaito-result.js            （result.jsonl を items.jsonl に当て直すだけ）
// 判定の結果は site/data/kaito/result.jsonl（1行1件：{url, result, quote, by, at}）に置き、items.jsonl の
// result・result_quote・result_by に当てる。kaito-build.js も書き出すときに同じものを当てる（applyResults）。
// 自治体のページを開くだけで、自治体には連絡しない。1つのホストには 1.2 秒あけて開く。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DIR = path.join(__dirname, '..', '..', 'site', 'data', 'kaito');
const IF = path.join(DIR, 'items.jsonl');
const RF = path.join(DIR, 'result.jsonl');
// 人（または Claude）が引いた文を読んで見直した結果。1行：{url, title?, result, by, at, why}。機械の判定より優先する
const VF = path.join(DIR, 'result-review.jsonl');
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []);
const writeJsonl = (f, rows) => fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');

// 結果の種類
//   reflected 反映した（回答に「〜しました」など、したことが書いてある）
//   considering 検討する／noted 参考にする・受け止める／not_reflected できない・予定はない
//   null 回答の部分が見つからない・どれとも読めない
const RESULTS = ['reflected', 'considering', 'noted', 'not_reflected'];

// 回答の見出し（短い行）
const ANS_HEAD = /^[\s【［\[〔<＜◆◇■□●○・(（]*(?:\d+\s*)?(?:(?:市|町|区|県|村|府|都|道|当局|担当課|担当部署|所管課|担当)(?:から)?の?)?(?:回答|お答え|ご回答|回答内容|回答要旨|考え方|対応(?:状況|結果|内容)?)(?:\s*[(（][^)）]{0,20}[)）])?[\s】］\]〕>＞:：)）]*$/;
// 行の途中の「回答：」「【回答】」、行の頭の「市の回答」
const ANS_INLINE = /(?:【(?:市|町|区|県|村|府|都|道)?の?回答】|(?:^|\s)(?:市|町|区|県|村)?の?(?:回答|お答え|考え方)\s*[:：]|^(?:市|町|区|県|村|府|都|道)の(?:回答|考え方))/;
// 意見の見出し（回答の見出しは、これより後ろにあるものを選ぶ。上のメニューなどの「回答」を拾わないため）
const Q_HEAD = /^[\s【［\[〔<＜◆◇■□●○・(（]*(?:\d+\s*)?(?:お寄せいただいた|いただいた|寄せられた)?(?:ご意見|ご質問|ご提言|ご提案|ご要望|意見|質問|提言|提案|要望|お便り|手紙)(?:の?(?:内容|要旨|概要))?[\s】］\]〕>＞:：)）]*$/;
// 回答の終わり（問い合わせ先・ページの下の部分）
const ANS_END = /^(?:このページ|お問い合わせ|問い合わせ先|問合せ先|このページに関する|担当課|担当部署|所管課|掲載日|更新日|アンケート|PDFファイル|Adobe|より良いウェブ|ページの先頭)/;

const DONE_WORD = '(?:設置|改善|修繕|変更|見直|追加|開始|実施|導入|反映|対応|掲載|整備|補修|撤去|改修|修正|更新|拡大|延長|増設|増便|配置|作成|記載|改め|交換|移設|新設|明記|周知|改定|拡充|充実|設け|始め|取り入れ|盛り込|改良|塗り直|清掃|剪定|伐採|設定|再開|運行|開設|表示|貼|張り替|植え替|調整|指導|徹底|掲出|伝達|是正|削除|訂正|点検|撤廃|廃止|要望|依頼|申し入れ)';
const DONE = new RegExp(`${DONE_WORD}[^。、]{0,14}(?:しました|いたしました|致しました|行いました|おこないました|始めました|ました)(?:[。！!]|$)|(?:する|行う|いたす)こと(?:と|に)(?:しました|いたしました|致しました|なりました)`);
const NOT_DONE_SENT = /予定|検討|今後|将来|できれば|すでに|既に|従来から|以前から|これまでも|ところですが|まいりました|参りました|てきました|ていました|ておりました|されていました|継続|をいただきました|を頂きました|がありました|ございました/;
const REJECT = /困難|考えておりません|考えていません|予定はありません|予定はございません|予定しておりません|できません|いたしかねます|致しかねます|しかねます|見送|難しい|行っておりません|考えはありません|考えはございません/;
const CONSIDER = /検討(?:して(?:まいり|参り|いき|行き)ます|いたします|致します|します|を進めて|を行って|してまいりたい|していきたい)|研究して(?:まいり|参り|いき)ます|協議して(?:まいり|参り|いき)ます/;
const NOTED = /参考に(?:させて|して)(?:いただ|まいり|参り)|参考と(?:させて|して)|今後の.{0,10}(?:参考|取組|事業)に|受け止め/;

const toText = (html) => html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(?:p|div|h\d|li|tr|dt|dd|th|td|section|article|table|ul|ol)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .split('\n').map((l) => l.replace(/[ \t　]+/g, ' ').trim()).filter(Boolean).join('\n');

// 回答の部分を取り出す。見つからなければ null
function answerPart(text, title) {
  let lines = text.split('\n');
  // 一覧のページの中の1件（PDF のページ・#の付いたページ）は、題名の後ろだけを見る
  if (title) {
    const key = title.replace(/[\s（(].{0,30}[)）]\s*$/, '').slice(0, 20);
    const i = key.length >= 6 ? text.indexOf(key) : -1;
    if (i < 0) return null;
    lines = text.slice(i, i + 2500).split('\n');
  }
  let start = -1;
  const qi = lines.findIndex((l) => l.length <= 24 && Q_HEAD.test(l));
  const heads = lines.map((l, i) => (l.length <= 24 && ANS_HEAD.test(l) ? i : -1)).filter((i) => i >= 0);
  // 意見の見出しの後ろの最初の回答の見出し。意見の見出しがなければ最後の回答の見出し
  const h = qi >= 0 ? heads.find((i) => i > qi) : heads[heads.length - 1];
  if (h !== undefined) start = h + 1;
  let first = '';
  if (start < 0) {
    for (let i = Math.max(qi, 0); i < lines.length; i++) {
      const m = lines[i].match(ANS_INLINE);
      if (m) { start = i + 1; first = lines[i].slice(m.index + m[0].length); break; }
    }
  }
  if (start < 0) return null;
  const out = first ? [first] : [];
  let n = first.length;
  for (let i = start; i < lines.length && n < 1500; i++) {
    if (ANS_END.test(lines[i])) break;
    out.push(lines[i]);
    n += lines[i].length;
  }
  // 回答の後ろの「この回答に対する意見募集」などの案内は読まない
  const s = out.join('\n').split(/[［\[【]?この回答に(?:対する|ついての)/)[0].trim();
  return s.length >= 10 ? s : null;
}

const sentences = (s) => s.replace(/\n/g, '').split(/(?<=[。！!])/).map((x) => x.trim()).filter(Boolean);
// 長い文は、判定のもとになった語のまわりを残す
const cut = (s, re) => {
  if (s.length <= 120) return s;
  const m = re && s.match(re);
  const end = m ? Math.min(s.length, m.index + m[0].length + 10) : 119;
  const from = Math.max(0, end - 118);
  return (from ? '…' : '') + s.slice(from, end) + (end < s.length ? '…' : '');
};

// 回答の部分の文から判定する
function judge(answer) {
  if (!answer) return { result: null, quote: null };
  const S = sentences(answer);
  const find = (re, not) => S.find((x) => re.test(x) && !(not && not.test(x)));
  let q;
  if ((q = find(DONE, NOT_DONE_SENT))) return { result: 'reflected', quote: cut(q, DONE) };
  if ((q = find(REJECT))) return { result: 'not_reflected', quote: cut(q, REJECT) };
  if ((q = find(CONSIDER))) return { result: 'considering', quote: cut(q, CONSIDER) };
  if ((q = find(NOTED))) return { result: 'noted', quote: cut(q, NOTED) };
  return { result: null, quote: null };
}

// result.jsonl を items にあてる（kaito-build.js からも使う）
function applyResults(items) {
  const R = new Map(readJsonl(RF).map((r) => [r.url + '\t' + (r.title || ''), r]));
  const V = new Map(readJsonl(VF).map((r) => [r.url + '\t' + (r.title || ''), r]));
  for (const it of items) {
    const k = it.url + '\t' + (it.file_title ? it.title : '');
    const r = R.get(k) || R.get(it.url + '\t');
    const v = V.get(k) || V.get(it.url + '\t');
    if (r && r.by === 'body') { it.result = r.result; it.result_quote = r.quote; it.result_by = 'body'; } else {
      delete it.result_quote;
      if (it.result) it.result_by = 'title'; else delete it.result_by;
    }
    if (v) { it.result = v.result; it.result_by = 'checked'; it.result_checked = v.by; } else delete it.result_checked;
  }
  return items;
}

// 検索の画面（/kaito）用。本文で判定したか見直したもので、結果のあるものだけ
// { asOf, rows: [[自治体, 題名, URL, 年月日, 結果, 回答の文, 見直したか], ...] }
const SF = path.join(__dirname, '..', '..', 'site', 'data', 'kaito-search.json');
function writeSearch(items) {
  const rows = items.filter((x) => x.result && RESULTS.includes(x.result) && (x.result_by === 'body' || x.result_by === 'checked'))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.muni.localeCompare(b.muni, 'ja'))
    .map((x) => [x.muni, x.title.slice(0, 100), x.url, x.date || '', x.result, x.result_quote || '', x.result_by === 'checked' ? 1 : 0]);
  const asOf = readJsonl(RF).reduce((m, r) => (r.at > m ? r.at : m), '');
  fs.writeFileSync(SF, JSON.stringify({ asOf, rows }) + '\n');
  return rows.length;
}

const lastAt = {};
async function get(url) {
  const host = new URL(url).host;
  const wait = (lastAt[host] || 0) + 1200 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastAt[host] = Date.now();
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    if (!r.ok) return { error: `HTTP ${r.status}` };
    const ct = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (/pdf/i.test(ct) || /\.pdf(?:$|[?#])/i.test(url)) return { pdf: buf };
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html;
    try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    return { html };
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'timeout' : String(e.message || e).slice(0, 60) };
  } finally { clearTimeout(t); }
}

function pdfText(buf, page) {
  const tmp = path.join(require('os').tmpdir(), `kaito-${process.pid}.pdf`);
  fs.writeFileSync(tmp, buf);
  try {
    const a = page ? ['-f', String(page), '-l', String(page)] : [];
    return execFileSync('pdftotext', [...a, '-layout', tmp, '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  } catch { return null; } finally { fs.rmSync(tmp, { force: true }); }
}

async function main() {
  const args = process.argv.slice(2);
  const items = readJsonl(IF);
  const R = new Map(readJsonl(RF).map((r) => [r.url + '\t' + (r.title || ''), r]));
  if (args.includes('--fetch')) {
    const keyOf = (it) => it.url + '\t' + (it.file_title ? it.title : '');
    const targets = items.filter((it) => args.includes('--all') || it.result === 'reflected' || it.result_by === 'body' || it.asks.length);
    const todo = targets.filter((it) => args.includes('--refetch') || !R.has(keyOf(it)) || R.get(keyOf(it)).by !== 'body');
    console.error(`判定し直す ${todo.length} 件（対象 ${targets.length} 件）`);
    const pages = new Map(); // 同じページ（PDF）を何度も開かない
    const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    for (const it of todo) {
      const [base, frag] = it.url.split('#');
      const page = /^page=(\d+)/.test(frag || '') ? Number(frag.slice(5)) : null;
      if (!pages.has(base)) pages.set(base, await get(base));
      const g = pages.get(base);
      let text = null;
      if (g.html) text = toText(g.html);
      else if (g.pdf) text = pdfText(g.pdf, page);
      const row = { url: it.url, title: it.file_title ? it.title : undefined, at };
      if (!text) { Object.assign(row, { result: null, quote: null, by: 'fetch_error', error: g.error || 'no text' }); } else {
        const ans = answerPart(text, it.file_title || frag ? it.title : null);
        Object.assign(row, judge(ans), { by: 'body' });
        if (!ans) row.note = '回答の部分が見つからない';
      }
      R.set(keyOf(it), row);
      console.error(`${row.result || '-'}\t${it.muni}\t${it.title.slice(0, 40)}\t${row.quote || row.note || row.error || ''}`);
    }
    writeJsonl(RF, [...R.values()].sort((a, b) => a.url.localeCompare(b.url)));
  }
  applyResults(items);
  writeJsonl(IF, items);
  writeSearch(items);
  const body = items.filter((x) => x.result_by === 'body' || x.result_by === 'checked');
  const c = (k) => body.filter((x) => x.result === k).length;
  console.log(`本文で判定 ${body.length} 件（うち見直し ${items.filter((x) => x.result_by === 'checked').length} 件）：反映 ${c('reflected')}・検討 ${c('considering')}・参考 ${c('noted')}・できない ${c('not_reflected')}・読めない ${c(null)}`);
}

module.exports = { answerPart, judge, toText, applyResults, writeSearch, RESULTS };
if (require.main === module) main();
