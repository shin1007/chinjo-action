#!/usr/bin/env node
// 議会事務局の電話番号が分かっていない議会について、公式サイトの議会トップ（intake の top_url）とそこから1階層のページを開き、
// 「議会事務局」の近くにある電話番号を拾って候補の一覧にする。site/data/tel.js は書き換えない（候補を人が見て確かめてから足す）。
//   node scripts/data/tel-crawl.js [--limit N] [--pref 福岡県]    → scripts/.intake-cache/tel/candidates.tsv
// 開いたページは scripts/.intake-cache/tel/ に置く（.gitignore 済み）。同じホストには1.2秒あけて開く。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const CACHE = path.join(ROOT, 'scripts', '.intake-cache', 'tel');
fs.mkdirSync(CACHE, { recursive: true });

// 都道府県ごとの TEL・SITES を読む
const TEL = {}; const SITES = {};
const ctx = { PrefData: { put: (p, d) => { TEL[p] = d.TEL || {}; SITES[p] = d.SITES || {}; } } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(ROOT, 'site/data/pref'))) vm.runInContext(fs.readFileSync(path.join(ROOT, 'site/data/pref', f), 'utf8'), ctx);

const tops = {};
const pages = {};
for (const l of fs.readFileSync(path.join(ROOT, 'site/data/intake/chinjo.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l);
  if (r.top_url) tops[`${r.pref}/${r.level === 'pref' ? '@' : r.name}`] = r.top_url;
  if (r.page_url) pages[`${r.pref}/${r.level === 'pref' ? '@' : r.name}`] = r.page_url; // 陳情の案内ページ。最初に見る
}

const yobo = {};
for (const l of fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.page_url) yobo[`${r.pref}/${r.level === 'pref' ? '@' : r.name}`] = r.page_url; }
const window_ = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'site/data/request-pages.js'), 'utf8'), { window: window_ });
const args = process.argv.slice(2);
const limit = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;
const DIRECTMODE = args.includes('--direct'); // 要望の出し方のページにある、担当課の直通番号を拾う（要望書用）
const MAINMODE = args.includes('--main'); // 役所の代表番号を拾う（要望書用）
const onlyPref = args.includes('--pref') ? args[args.indexOf('--pref') + 1] : '';

const slug = (u) => u.replace(/[^\w.-]/g, '_').slice(0, 150);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lastAt = {};
async function open(url) {
  const f = path.join(CACHE, slug(url) + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const host = new URL(url).host;
  const wait = (lastAt[host] || 0) + 1200 - Date.now();
  lastAt[host] = Date.now() + Math.max(0, wait);
  if (wait > 0) await sleep(wait);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  let out;
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    const buf = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get('content-type') || '';
    if (ct && !/html/i.test(ct)) out = { url, status: r.status, error: ct };
    else {
      const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
      let html;
      try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
      const links = [...html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => {
        let href; try { href = new URL(m[1].replace(/&amp;/g, '&'), r.url).href; } catch { return null; }
        return { href, text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() };
      }).filter(Boolean);
      // 画像の代わりの文（alt）も本文として読む。電話番号の画像は、あとで文字に直す（OCR）ために一覧にしておく
      const imgs = [...html.matchAll(/<img\s[^>]*>/gi)].map((m) => {
        const src = (m[0].match(/\ssrc=["']([^"']+)["']/i) || [])[1];
        const alt = ((m[0].match(/\salt=["']([^"']*)["']/i) || [])[1] || '').trim();
        let href; try { href = src && new URL(src.replace(/&amp;/g, '&'), r.url).href; } catch { href = null; }
        return href ? { src: href, alt } : null;
      }).filter(Boolean);
      const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<img\s[^>]*\salt=["']([^"']+)["'][^>]*>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t\r\n]+/g, ' ');
      out = { url, finalUrl: r.url, status: r.status, text: text.slice(0, 60000), links: links.slice(0, 400), imgs: imgs.slice(0, 200) };
    }
  } catch (e) { out = { url, status: 0, error: String(e.message || e) }; } finally { clearTimeout(t); }
  fs.writeFileSync(f, JSON.stringify(out));
  return out;
}

// 電話番号：03-1234-5678・0948-22-1111・0948(22)1111・０９４８－２２－１１１１ など
const norm = (s) => s.normalize('NFKC').replace(/[‐‑–—−ー－]/g, '-');
const TELRE = /0\d{1,4}\s?[-(（)）]\s?\d{1,4}\s?[-)）]\s?\d{3,4}/g;
const clean = (n) => norm(n).replace(/\s/g, '').replace(/[()（）]/g, '-').replace(/--/g, '-');
const valid = (n) => /^0\d{1,4}-\d{1,4}-\d{3,4}$/.test(n) && n.replace(/-/g, '').length === 10;
// 議会事務局の近く（前後40字）にある番号。FAX は除く
function gikaiTels(text, url) {
  const inGikai = /gikai|assembly|giji|council|shigikai|chogikai/i.test(url || "");
  const t = norm(text);
  const found = [];
  for (const m of t.matchAll(/議会事務局|議会事務所|議会局|事務局/g)) {
    // 教育委員会事務局などは除く。「事務局」だけのときは、議会のページ（URL に gikai など）にあるものだけ
    if (m[0] === "事務局" && (!inGikai || /委員会$|委員$|協議会$|連合$|組合$|審議会$/.test(t.slice(Math.max(0, m.index - 6), m.index)))) continue;
    const seg = t.slice(Math.max(0, m.index - 20), m.index + 90);
    for (const x of seg.matchAll(TELRE)) {
      const before = seg.slice(Math.max(0, x.index - 12), x.index);
      if (/FAX|ＦＡＸ|ファックス|ファクス|fax/i.test(before)) continue;
      const n = clean(x[0]);
      if (valid(n)) found.push({ n, quote: seg.replace(/\s+/g, ' ').trim() });
    }
  }
  return found;
}
const LINKRE = /議会事務局|事務局|お問い合わせ|問い合わせ|連絡先|アクセス|議会案内|議会について|概要/;

// 役所の代表番号：「代表」の近く、なければ「電話」「TEL」の近くの番号。FAX は除く
function mainTels(text) {
  const t = norm(text);
  const found = [];
  for (const x of t.matchAll(TELRE)) {
    const before = t.slice(Math.max(0, x.index - 40), x.index);
    const after = t.slice(x.index + x[0].length, x.index + x[0].length + 12);
    if (/FAX|ＦＡＸ|ファックス|ファクス|fax/i.test(before.slice(-12))) continue;
    const n = clean(x[0]);
    if (!valid(n)) continue;
    const rep = /代表/.test(before.slice(-14) + after);
    if (rep || /電話|TEL|Tel|tel|☎/.test(before.slice(-14))) found.push({ n, rep, quote: (before.slice(-30) + x[0] + after).replace(/s+/g, ' ').trim() });
  }
  return found.sort((a, b) => b.rep - a.rep);
}
// 要望・意見の出し方のページ：番号の直前にある課・室・係の名前と一緒に拾う（FAX は除く）
const DEPT = /([一-龥ぁ-んァ-ヶー・]{2,16}(?:課|室|係|局|センター|窓口|班|部))[\s:：【】（）()　〒\-0-9a-zA-Z.,、。\/]*$/;
function directTels(text) {
  const t = norm(text);
  const found = [];
  for (const x of t.matchAll(TELRE)) {
    const before = t.slice(Math.max(0, x.index - 90), x.index);
    if (/FAX|ＦＡＸ|ファックス|ファクス|fax/i.test(before.slice(-12))) continue;
    const n = clean(x[0]);
    if (!valid(n)) continue;
    // 番号のあとに「(総務課直通)」と書いてあるとき
    const af = t.slice(x.index + x[0].length, x.index + x[0].length + 20).match(/^\s*[（(]\s*([^）)]{2,16}?)\s*(?:直通|担当)/);
    if (af) { found.push({ n, dept: af[1], quote: (before.slice(-30) + x[0] + af[0]).replace(/\s+/g, ' ').trim(), score: 4 }); continue; }
    const d = before.replace(/(電話番号|電話|TEL|Tel|tel|直通|代表|〒[\d-]+|[都道府県市区町村郡][^\s]{0,12}[0-9]+[^\s]*)/g, ' ').match(DEPT);
    if (d) {
      const quote = (before.slice(-40) + x[0]).replace(/\s+/g, ' ').trim();
      found.push({ n, dept: d[1], quote, score: (/直通/.test(quote) ? 3 : 0) + (/お問い合わせ|問い合わせ先|担当/.test(quote) ? 2 : 0) + (/広聴|広報|秘書|市民の声|相談|企画|政策|総務/.test(d[1]) ? 1 : 0) });
    }
  }
  return found.sort((a, b) => b.score - a.score);
}
async function oneDirect(id, top) {
  const p = await open(top);
  if (p.error || !p.text) return { id, fail: p.error || p.status };
  return { id, hits: directTels(p.text).map((h) => ({ ...h, url: p.finalUrl || top })) };
}
async function oneMain(id, top) {
  const p = await open(top);
  if (p.error || !p.text) return { id, fail: p.error || p.status };
  const hits = mainTels(p.text).map((h) => ({ ...h, url: p.finalUrl || top }));
  return { id, hits };
}
// 結果に、開いたページの記録（trace）と、見つからなかった理由（reason）を付ける
//   開けなかった：議会のページを開けなかった（接続できない・拒否された・時間切れ・404 など）
//   リンクなし：開けたが、「事務局」「お問い合わせ」などのリンクがなかった
//   番号なし：開けて、リンク先も見たが、議会事務局の近くに番号がなかった
const reasonOf = (trace, nFirst = 1) => {
  if (!trace.some((t) => t.ok)) return `開けなかった（${trace[0] ? trace[0].why : ''}）`;
  if (trace.length <= nFirst) return `リンクなし（${trace.filter((t) => t.ok).length}ページだけ見た）`;
  return `番号なし（${trace.filter((t) => t.ok).length}ページ見た・開けなかった${trace.filter((t) => !t.ok).length}ページ）`;
};
// ページにある電話番号（FAX は除く）。議会事務局の近くになかったときに、人が選べるよう残す
const anyTels = (text) => {
  const t = norm(text || '');
  const out = [];
  for (const x of t.matchAll(TELRE)) {
    const before = t.slice(Math.max(0, x.index - 28), x.index);
    if (/FAX|ＦＡＸ|ファックス|ファクス|fax/i.test(before.slice(-12))) continue;
    const n = clean(x[0]);
    if (valid(n) && !out.some((o) => o.n === n)) out.push({ n, before: before.replace(/\s+/g, ' ').trim() });
  }
  return out.slice(0, 4);
};
const mark = (p, u) => ({ url: u, ok: !!p.text, tels: anyTels(p.text), why: p.error || (p.status >= 400 ? `HTTP ${p.status}` : p.status === 0 ? '接続できない' : '') });
// 画像に書いてある電話番号を、tesseract（日本語・英語）で文字に直す。直した番号は確かめが要るので、足す前に人が見る
const { execFileSync } = require('child_process');
const IMGRE = /tel|phone|denwa|contact|inquiry|footer|jimukyoku|電話|連絡|問い合わせ|問合せ|事務局/i;
async function ocrImages(page) {
  const host = (() => { try { return new URL(page.finalUrl || page.url).host; } catch { return ''; } })();
  const pics = (page.imgs || []).filter((m) => IMGRE.test(`${m.alt} ${m.src}`) && /\.(png|jpe?g|gif)(\?|$)/i.test(m.src) && new URL(m.src).host === host).slice(0, 4);
  const out = [];
  for (const m of pics) {
    const file = path.join(CACHE, 'img-' + slug(m.src));
    try {
      if (!fs.existsSync(file)) {
        const wait = (lastAt[host] || 0) + 1200 - Date.now();
        lastAt[host] = Date.now() + Math.max(0, wait);
        if (wait > 0) await sleep(wait);
        const r = await fetch(m.src, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)' }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) continue;
        fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      const txt = execFileSync('tesseract', [file, 'stdout', '-l', 'jpn+eng', '--psm', '6'], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
      out.push({ src: m.src, text: txt.replace(/\s+/g, ' ') });
    } catch { /* 読めない画像は飛ばす */ }
  }
  return out;
}

// 見る順：陳情の案内ページ（page_url）→ 議会のトップ → そこからのリンク（最大8）。どれかで見つかったら止める。
// 見つからなかったら、見たページにある電話番号の画像を文字に直して探す（結果の quote の先頭に【画像】を付ける）
async function one(id, top) {
  const trace = [];
  const first = [...new Set([pages[id], top].filter(Boolean))];
  let hits = [];
  const seenPages = [];
  const look = async (u) => {
    const q = await open(u);
    trace.push(mark(q, u));
    if (q.text) {
      seenPages.push(q);
      hits = hits.concat(gikaiTels(q.text, q.finalUrl || u).map((h) => ({ ...h, url: q.finalUrl || u })));
    }
    return q;
  };
  let topPage = null;
  for (const u of first) { const q = await look(u); if (!topPage && q.text) topPage = q; if (hits.length) break; }
  if (!topPage) return { id, fail: trace[0] && trace[0].why, trace, reason: reasonOf(trace, first.length) };
  if (!hits.length) {
    const host = new URL(topPage.finalUrl || topPage.url || first[0]).host;
    const pool = seenPages.flatMap((p) => p.links || []);
    const next = [...new Set(pool.filter((l) => LINKRE.test(l.text) && new URL(l.href).host === host && !/\.(pdf|docx?|xlsx?)$/i.test(l.href)).map((l) => l.href))].filter((u) => !first.includes(u)).slice(0, 8);
    for (const u of next) { await look(u); if (hits.length) break; }
  }
  if (!hits.length && !args.includes('--no-ocr')) {
    for (const p of seenPages.slice(0, 3)) {
      for (const o of await ocrImages(p)) {
        const hs = gikaiTels(o.text, p.finalUrl || p.url);
        // 画像の文字の中に議会事務局の文字がないときも、番号があれば拾う（議会のページの電話の画像なので）
        const any = hs.length ? hs : anyTels(o.text).slice(0, 1).map((x) => ({ n: x.n, quote: o.text.slice(0, 80) }));
        for (const h of any) hits.push({ n: h.n, quote: `【画像】${h.quote}`, url: p.finalUrl || p.url });
      }
      if (hits.length) break;
    }
  }
  return { id, hits, trace, reason: hits.length ? '' : reasonOf(trace, first.length) };
}

(async () => {
  const todo = [];
  for (const pref of Object.keys(SITES)) {
    if (onlyPref && pref !== onlyPref) continue;
    for (const key of Object.keys(SITES[pref])) {
      const t = (TEL[pref] || {})[key];
      if (DIRECTMODE) {
        const yp = yobo[`${pref}/${key}`] || (window_.REQUEST_PAGES || {})[`${pref}/${key}`] && window_.REQUEST_PAGES[`${pref}/${key}`][0];
        if (yp) todo.push({ id: `${pref}/${key}`, top: yp });
        continue;
      }
      if (MAINMODE) {
        if (t && t[0] === 'main') continue;
        if (SITES[pref][key][0]) todo.push({ id: `${pref}/${key}`, top: SITES[pref][key][0] });
        continue;
      }
      if (t && t[0] === 'gikai') continue;
      const top = tops[`${pref}/${key}`] || SITES[pref][key][2] || SITES[pref][key][1];
      if (top) todo.push({ id: `${pref}/${key}`, top });
    }
  }
  const list = todo.slice(0, limit);
  console.error(`対象 ${list.length} 件（議会事務局の番号がまだない議会のうち、議会のページがあるもの）`);
  const out = []; const reports = []; let i = 0; let ok = 0;
  const worker = async () => {
    while (i < list.length) {
      const e = list[i++];
      const r = await (DIRECTMODE ? oneDirect : MAINMODE ? oneMain : one)(e.id, e.top).catch((x) => ({ id: e.id, fail: String(x) }));
      const seen = (r.trace || []).flatMap((t) => (t.tels || []).map((x) => `${x.n}（${x.before}）`)).slice(0, 5).join(' / ');
      reports.push([e.id, e.top, r.reason || (r.hits && r.hits.length ? '見つけた' : `エラー（${r.fail}）`), (r.trace || []).length, (r.trace || []).filter((t) => !t.ok).map((t) => t.url).join(' '), seen].join('\t'));
      if (r.hits && r.hits.length) {
        ok++;
        const best = r.hits[0];
        out.push([e.id, best.n, best.url, best.quote, new Set(r.hits.map((h) => h.n)).size, best.dept || ''].join('\t'));
      }
      if (i % 50 === 0) console.error(`${i}/${list.length} 見つけた ${ok}`);
    }
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  fs.writeFileSync(path.join(CACHE, DIRECTMODE ? 'candidates-direct.tsv' : MAINMODE ? 'candidates-main.tsv' : 'candidates.tsv'), ['id\t番号\tページ\t近くの文\t別の番号の数\t課', ...out].join('\n') + '\n');
  fs.writeFileSync(path.join(CACHE, 'report.tsv'), ['id\t開いたページ\t結果\t見たページ数\t開けなかったページ\tページにあった番号', ...reports].join('\n') + '\n');
  console.error(`候補 ${out.length} 件 → scripts/.intake-cache/tel/candidates.tsv`);
})();
