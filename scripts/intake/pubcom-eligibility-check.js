#!/usr/bin/env node
// Muse の返事（result_all547.tsv）の「住民以外の扱い（公式の文言）｜URL」を、公式ページを開いて原文と突き合わせる。
//   node scripts/intake/pubcom-eligibility-check.js <result.tsv> [--out scripts/.intake-cache/pubcom-eligibility-check.json]
// Muse の文言は要約のことがあるので、そのままは使わない。ページに書いてある文（原文）を拾い、Muse の挙げた条件（住所・在勤・在学・事業所・利害関係・納税・どなたでも）が
// 原文に全部あるものだけを「確かめた（ok）」とする。足りない条件があれば partial、ページが開けない・文が見つからなければ fail（理由つき）。
// 自治体には問い合わせない。公開されているページを1回ずつ読むだけ。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const tsv = process.argv[2];
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? process.argv[outArg + 1] : path.join(ROOT, 'scripts/.intake-cache/pubcom-eligibility-check.json');
if (require.main === module && !tsv) { console.error('使い方: node scripts/intake/pubcom-eligibility-check.js <result.tsv>'); process.exit(1); }

const strip = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/[\s\u200b]+/g, ' ').trim();
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, '');
const { execFileSync } = require('child_process'), os = require('os');
function pdfText(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcel-')); const f = path.join(dir, 'a.pdf');
  try { fs.writeFileSync(f, buf); return execFileSync('pdftotext', ['-q', f, '-'], { timeout: 30000, maxBuffer: 20e6 }).toString('utf8').replace(/[\s\u200b]+/g, ' ').trim(); }
  catch { return ''; } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
}
async function get(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(25000), redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    if (r.status >= 400) return { err: 'HTTP ' + r.status };
    const ct = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length) return { err: `空の応答（HTTP ${r.status}）。自動の取得を拒まれた可能性` };
    if (/pdf/.test(ct) || buf.subarray(0, 5).toString() === '%PDF-') return { url: r.url, text: pdfText(buf), pdf: true };
    if (/octet|word|excel/.test(ct)) return { err: 'html以外（' + ct.split(';')[0] + '）' };
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html; try { html = new TextDecoder(/s(hift)?[-_]?jis|windows-31j|x-sjis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    const links = [...html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, h, tx]) => { try { return { href: new URL(h, r.url).href, text: strip(tx).slice(0, 80) }; } catch { return null; } }).filter(Boolean);
    return { url: r.url, text: strip(html), links };
  } catch (e) { return { err: String(e.name || e.message || e) }; }
}
// 条件の種類。Muse の文言と、ページの原文の両方から拾う。
const CATS = {
  住所: /住所|在住|居住|住んで|住民|お?住まい|住む/,
  勤務: /在勤|勤務|通勤|勤め|働い/,
  在学: /在学|通学/,
  事業所: /事務所|事業所|法人|団体|事業を営|事業を行|活動の拠点/,
  利害: /利害関係|関係を有|関係がある|関わり/,
  納税: /納税|税を納め/,
  誰でも: /どなたでも|何人も|誰でも|だれでも|市外|区域外|県外|問わず|制限(は)?(あり|ござい)ません|限らず/,
};
const cats = (s) => Object.keys(CATS).filter((k) => CATS[k].test(s));
// ページの中の「意見を出せる人」の段落を拾う：見出しらしい語の直後の300字と、その語を含む文
const ASK = /(意見|提言|ご意見)[等を]*(を)?(提出|述べる|出す|お寄せ)[^。]{0,8}(できる|できます|することができ)|提出できる(者|方|人|かた|もの)|意見(等)?を?提出(する)?(者|方|人)|対象(者)?(は|：|:)|応募(資格|できる)|意見を?(お?寄せ|出)(いただ|ください|できる)/;
// 窓の始まりを、直前の空白・句点まで戻す（語の途中で切らない。40字まで）
function back(t, i) { for (let j = i; j > Math.max(0, i - 40); j--) if (/[\s。．、）)]/.test(t[j - 1])) return j; return Math.max(0, i - 20); }
function windows(text) {
  const t = text, out = [];
  const re = new RegExp(ASK.source, 'g'); let m;
  while ((m = re.exec(t))) { const a = Math.max(0, m.index - 30); out.push(t.slice(a, m.index + 330)); re.lastIndex = m.index + 200; if (out.length >= 12) break; }
  return out;
}

module.exports = { publish, get, cats, windows, back, CATS, ASK, strip };
// 確かめた（ok）の分を、site/data/pubcom-eligibility.json（画面用：条件の種類・出典・確かめた日）に足す。原文の抜き出しは docs の表に書く。
function publish(done, tableOut) {
  const f = path.join(ROOT, 'site/data/pubcom-eligibility.json');
  let site = {}; try { site = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const rowsMd = [];
  for (const [id, v] of Object.entries(done).sort()) {
    if (v.status !== 'ok') continue;
    const qc = v.quoteCats || [];
    const open = qc.includes('誰でも') && !/限ります|限る|限り/.test(v.quote);
    site[id] = { k: open ? 'open' : 'limited', c: qc.filter((x) => x !== '誰でも'), u: v.finalUrl || v.url, d: today };
    rowsMd.push(`| ${id.replace('/', ' ')} | ${v.quote.replace(/\|/g, '／')} | [開く](${v.finalUrl || v.url}) |`);
  }
  fs.writeFileSync(f, JSON.stringify(Object.fromEntries(Object.entries(site).sort(([a], [b]) => (a < b ? -1 : 1))), null, 0).replace(/\},"/g, '},\n"') + '\n');
  fs.writeFileSync(tableOut || path.join(path.dirname(OUT), 'pubcom-eligibility-table.md'), rowsMd.join('\n') + '\n');
}
if (require.main === module) (async () => {
  const rows = fs.readFileSync(tsv, 'utf8').split('\n').map((l) => l.split('\t')).slice(1).filter((r) => r[0] && r[5] && r[5].trim());
  let done = {}; try { done = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const q = rows.filter((r) => !done[r[0]]);
  const cache = new Map();
  async function work(r) {
    const id = r[0]; const [claim, url] = r[5].split('｜');
    const res = { claim: claim.trim(), url: (url || '').trim(), claimCats: cats(claim) };
    if (!/^https?:/.test(res.url)) { res.status = 'fail'; res.why = 'URL がない'; done[id] = res; return; }
    let pg = cache.get(res.url); if (!pg) { pg = await get(res.url); cache.set(res.url, pg); }
    if (pg.err) { res.status = 'fail'; res.why = pg.err; done[id] = res; return; }
    res.finalUrl = pg.url;
    let wins = windows(pg.text);
    // 見出しの語が合わないページ：Muse の挙げた条件の語の少し前から始まる窓も足す
    for (const k of res.claimCats) { const re = new RegExp(CATS[k].source, 'g'); let m, c = 0; while ((m = re.exec(pg.text)) && c++ < 6) wins.push(pg.text.slice(back(pg.text, m.index), m.index + 400)); }
    // 窓を、提出方法・期間などの次の項目の手前で切り、220字までにして、原文の抜き出しにする
    const ANY = new RegExp([ASK.source, ...Object.values(CATS).map((r) => r.source)].join('|'));
    const cut = (w) => { const o = Math.max(0, w.search(ANY)) + 12; const m = w.slice(o).search(/提出方法|提出先|応募方法|意見の提出|募集期間|問い合わせ|閲覧|様式|資料|※|お寄せください|ご覧/); let t = (m >= 0 ? w.slice(0, o + m) : w).trim(); if (t.length > 220) t = t.slice(0, 220).replace(/[^。）)」]*$/, '') || t.slice(0, 220); return t; };
    let best = null, bestN = -1;
    for (const w of wins.map(cut)) { const c = cats(w); const n = res.claimCats.filter((k) => c.includes(k)).length; if (n > bestN || (n === bestN && best && w.length < best.length && w.length > 30)) { best = w; bestN = n; } }
    res.pageHas = res.claimCats.filter((k) => cats(pg.text).includes(k));
    if (best && bestN === res.claimCats.length && bestN > 0) { res.status = 'ok'; res.quote = best; res.quoteCats = cats(best); }
    else if (best && bestN > 0) { res.status = 'partial'; res.quote = best; res.missing = res.claimCats.filter((k) => !cats(best).includes(k)); }
    else { res.status = 'fail'; res.why = wins.length ? '意見を出せる人の文はあるが、条件の語が合わない' : '意見を出せる人を述べる文が見つからない（JavaScript 表示・別ページ・画像の可能性）' + (pg.pdf && !pg.text ? '（PDF から文字が取れない）' : ''); if (wins[0]) res.quote = cut(wins[0]); }
    done[id] = res;
  }
  let i = 0; const N = 6;
  await Promise.all(Array.from({ length: N }, async () => { while (i < q.length) { const r = q[i++]; await work(r); if (i % 20 === 0) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(done, null, 1)); console.error(i + '/' + q.length); } } }));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(done, null, 1));
  if (process.argv.includes('--publish')) publish(done);
  const c = {}; for (const v of Object.values(done)) c[v.status] = (c[v.status] || 0) + 1;
  console.log('調べた', Object.keys(done).length, c);
})();
