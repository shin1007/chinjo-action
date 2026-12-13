// 議員の名簿（site/data/roster/<都道府県>.json）の公式ページを開き直し、「議長」と書かれたすぐそばの名前を議長として足す。
//   node scripts/roster/roster-chairs.js            … 全部の議会
//   node scripts/roster/roster-chairs.js --only 東京都  … その都道府県だけ
//   node scripts/roster/roster-chairs.js --show 東京都/墨田区 … 1件だけ見せる（書かない）
// 結果：各議会の行に chair（名簿の names のうちの1人）と chair_checked_at を書く。見つからない・2人以上の候補があるときは書かない。
// 議長は選挙や交代で変わるので、作成画面では「名簿から自動で読み取り。確かめてください」と出す。
// 名簿に「議長」の印がないときは、議会のトップページ（site/data/intake/chinjo.jsonl の top_url）と、そこからの「議長あいさつ」「正副議長」などの
// ページ（3つまで）で、名簿の名前のうち「議長」のすぐそばにある人を探す（#721）。そこで見つけたときは、そのページを chair_url に残す。
// ページを開けなかったとき（サイトが落ちている・ボット拒否）は、前に読み取った議長を消さずに残す。
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', '..', 'site', 'data', 'roster');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--only');
const show = arg('--show');

async function get(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; petition-guide-checker)', 'Accept-Language': 'ja' } });
    if (!r.ok || /pdf/i.test(r.headers.get('content-type') || '')) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    try { return new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { return buf.toString('utf8'); }
  } catch { return ''; } finally { clearTimeout(timer); }
}

// 本文を1行の文字にする（空白は消して、名前を空白なしで探す）
const flatten = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ')
  .replace(/<rt>[\s\S]*?<\/rt>|<rp>[\s\S]*?<\/rp>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/[\s　]+/g, '');

function findChair(text, names) {
  const flat = names.map((n) => [n, n.replace(/ /g, '')]);
  const hits = new Map();
  // 「議長」（副議長・議長選挙などは除く）のすぐ後ろ15字か、すぐ前8字にある名前
  for (const m of text.matchAll(/議長/g)) {
    const i = m.index;
    if (text[i - 1] === '副' || /^議長(選|室|あて|宛|へ|の|が|は|交際|会|記者|挨拶|あいさつ|就任|として|職)/.test(text.slice(i, i + 5))) continue;
    const after = text.slice(i + 2, i + 17);
    const before = text.slice(Math.max(0, i - 8), i);
    for (const [n, f] of flat) {
      if (after.replace(/^[：:）)】-]{0,2}/, '').startsWith(f) || before.endsWith(f)) hits.set(n, (hits.get(n) || 0) + 1);
    }
  }
  return [...hits.keys()];
}

// 議長のページへのリンクの題名（「議長あいさつ」「正副議長の紹介」「議長・副議長」など）
const CHAIR_LINK = /議長(?:あいさつ|挨拶|の挨拶|のあいさつ|・副議長|副議長|の紹介|紹介|室|のページ|就任)|正副議長|議長・副議長/;
function chairLinks(html, base) {
  const out = [];
  for (const m of String(html).matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    if (!CHAIR_LINK.test(title)) continue;
    try {
      const u = new URL(m[1].replace(/&amp;/g, '&'), base);
      if (/^https?:$/.test(u.protocol) && !/\.pdf$/i.test(u.pathname) && !out.includes(u.href)) out.push(u.href);
    } catch { /* 読めない URL は飛ばす */ }
  }
  return out.slice(0, 3);
}

function topUrls() {
  const file = path.join(__dirname, '..', '..', 'site', 'data', 'intake', 'chinjo.jsonl');
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    if (r.top_url) out[r.id] = r.top_url;
  }
  return out;
}

// 1議会分：{ chair, url }（url は名簿でないページで見つけたとき）。どのページも開けなかったときは { failed: true }
async function chairOf(id, r, tops) {
  const h = await get(r.url);
  let opened = !!h;
  if (h) {
    const c = findChair(flatten(h), r.names);
    if (c.length === 1) return { chair: c[0] };
    if (c.length > 1) return {};
  }
  const top = tops[id];
  if (!top) return opened ? {} : { failed: true };
  const t = await get(top);
  if (!t) return opened ? {} : { failed: true };
  opened = true;
  const c = findChair(flatten(t), r.names);
  if (c.length === 1) return { chair: c[0], url: top };
  if (c.length > 1) return {};
  for (const u of chairLinks(t, top)) {
    const x = await get(u);
    if (!x) continue;
    const d = findChair(flatten(x), r.names);
    if (d.length === 1) return { chair: d[0], url: u };
    if (d.length > 1) return {};
  }
  return {};
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const tops = topUrls();
  let found = 0; let total = 0; let viaTop = 0; let kept = 0;
  for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.startsWith('.'))) {
    const pref = file.replace(/\.json$/, '');
    if (only && pref !== only) continue;
    if (show && !show.startsWith(`${pref}/`)) continue;
    const p = path.join(DIR, file);
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    const list = Object.entries(data).filter(([id, r]) => r.url && (r.names || []).length && (!show || id === show));
    let i = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < list.length) {
        const [id, r] = list[i++];
        total++;
        const c = await chairOf(id, r, tops);
        if (show) { console.log(id, r.url, c); continue; }
        if (c.failed) { if (r.chair) kept++; continue; }
        if (c.chair) {
          r.chair = c.chair; r.chair_checked_at = today; found++;
          if (c.url) { r.chair_url = c.url; viaTop++; } else delete r.chair_url;
        } else { delete r.chair; delete r.chair_checked_at; delete r.chair_url; }
      }
    }));
    if (!show) fs.writeFileSync(p, `${JSON.stringify(data).replace(/,"(?=[^"]+\/)/g, ',\n"')}\n`);
    if (!show) console.log(pref, `${found}/${total}`);
  }
  if (!show) console.log(`議長を読み取れた議会：${found}/${total}（うち名簿以外のページ ${viaTop}。開けず前の値を残した ${kept}）`);
}

module.exports = { findChair, flatten, chairLinks };
if (require.main === module) main();
