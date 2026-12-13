#!/usr/bin/env node
// 週1回の差分（pubcom-watch.js）で拾えていない理由を、ページごとに分けて数える。自治体には連絡しない（1ページを開くだけ）。
//   node scripts/intake/pubcom-diagnose.js [--limit N]   # 結果は scripts/.intake-cache/pubcom-diagnose.json（公開しない）と、集計の表
// 分け方：
//   fetch_failed   ページが開けない
//   js_or_empty    リンクがほとんどない（JavaScript で表示されている疑い）
//   none_stated    「現在募集中の案件はありません」などと書いてある（拾い漏れではない）
//   no_case_link   リンクはあるが、案件らしい題名のものが0件（題名の語で絞っているため漏れている疑い。ゆるい条件の候補数も数える）
//   has_case       案件らしいリンクがある。その案件ページを最大3件開いて、締切が読めるかを分ける
const fs = require('fs'), path = require('path');
const api = require('../../api/local-public-comments.js');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'scripts/.intake-cache/pubcom-diagnose.json');
const feeds = require('../../site/data/pubcom-feeds.json');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const limit = +arg('--limit', 99999);
const UA = 'chinjo-action (weekly public comment check; https://chinjo-action.vercel.app)';
const strip = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function get(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'User-Agent': UA, 'Accept-Language': 'ja' } });
    if (!r.ok) return { err: 'HTTP ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer()); const ct = r.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || buf.subarray(0, 3000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
    let html; try { html = new TextDecoder(/s(hift)?[-_]?jis/i.test(cs) ? 'shift_jis' : /euc/i.test(cs) ? 'euc-jp' : cs.toLowerCase()).decode(buf); } catch { html = buf.toString('utf8'); }
    return { url: r.url, html };
  } catch (e) { return { err: String(e.name || e) }; }
}
const NONE = /(現在|ただいま|今)[^。]{0,20}(募集(中)?の?(案件|意見)?[^。]{0,6}(は)?(ありません|ございません|なし)|実施(して|中)[^。]{0,6}(ありません|いません|なし))|募集中の(案件|意見募集)[^。]{0,8}(ありません|なし)|該当(する)?(案件|情報)[^。]{0,6}(ありません|なし)/;
const NAV = /トップ|ホーム|サイトマップ|お問い合わせ|アクセス|個人情報|リンク集|English|文字サイズ|検索|メニュー|ページの先頭/;
(async () => {
  const open = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/state/pubcom-open.json'), 'utf8')).items; } catch { return {}; } })();
  const rows = fs.readFileSync(path.join(ROOT, 'site/data/intake/yobo.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
    .filter((r) => r.pubcom_url && !(r.id in feeds)).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(0, limit);
  const res = {}; let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < rows.length) {
    const r = rows[i++]; const o = { url: r.pubcom_url, pop: r.population };
    const p = await get(r.pubcom_url);
    if (p.err) { o.cls = 'fetch_failed'; o.err = p.err; res[r.id] = o; continue; }
    const host = new URL(p.url).host; const text = strip(p.html);
    const anchors = [...p.html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => { try { const u = new URL(m[1], p.url); return { url: u.href, host: u.host, title: strip(m[2]).slice(0, 120), pdf: /\.pdf$/i.test(u.pathname) }; } catch { return null; } }).filter(Boolean);
    const same = anchors.filter((a) => a.host === host && /^https?:/.test(a.url));
    o.anchors = same.length; o.textLen = text.length; o.hasNoscript = /<noscript/i.test(p.html);
    const caseLinks = same.filter((a) => !a.pdf && a.title.length >= 8 && api.IS_CASE.test(a.title) && !api.NOT_CASE.test(a.title));
    // ゆるい条件：このページと同じ階層の下、または url に pubcom・comment・iken・boshu を含み、題名が8字以上でナビでないもの
    const dir = new URL(p.url).pathname.replace(/[^/]*$/, '');
    const loose = same.filter((a) => !a.pdf && a.title.length >= 8 && !NAV.test(a.title) && !api.NOT_CASE.test(a.title) && (new URL(a.url).pathname.startsWith(dir) && dir.length > 1 || /pub|comment|iken|boshu|kobo|bosyu/i.test(a.url)) && a.url !== p.url);
    o.caseLinks = caseLinks.length; o.looseOnly = loose.filter((a) => !caseLinks.some((c) => c.url === a.url)).length;
    o.sampleLoose = loose.filter((a) => !caseLinks.some((c) => c.url === a.url)).slice(0, 3).map((a) => a.title.slice(0, 40));
    if (same.length < 12 || text.length < 300) o.cls = 'js_or_empty';
    else if (NONE.test(text)) o.cls = 'none_stated';
    else if (!caseLinks.length) o.cls = o.looseOnly ? 'no_case_link_but_loose' : 'no_case_link';
    else {
      o.cls = 'has_case';
      if ((open[r.id] || []).length) o.sub = 'open_found';
      else {
        const sub = { future: 0, past: 0, period_unparsed: 0, no_period: 0, pdf_only: 0, result_page: 0, fail: 0 };
        o.noPeriodUrls = [];
        // 一覧の上から最大8件の案件ページを見る（前は3件で、解説・結果のページに当たって漏れていた）
        for (const c of caseLinks.slice(0, 8)) {
          const g = await get(c.url);
          if (g.err) { sub.fail++; continue; }
          const t = strip(g.html); const d = api.findDeadline(c.title + ' ' + t);
          if (d) { if (d >= api.today()) sub.future++; else sub.past++; }
          else if (/(募集|公募|受付|意見|提出)[^。]{0,6}期間|締切|締め切り|期限/.test(t)) sub.period_unparsed++;
          else if (/結果|公表|ご意見と(市|町|村|県|区)の|意見の概要|実施状況|実施結果/.test(c.title + ' ' + t.slice(0, 600))) sub.result_page++;
          else if (/\.pdf/i.test(g.html)) sub.pdf_only++;
          else { sub.no_period++; if (o.noPeriodUrls.length < 2) o.noPeriodUrls.push(c.url); }
        }
        o.sample = sub;
        o.sub = sub.future ? 'future_unseen' : sub.period_unparsed ? 'period_unparsed' : sub.pdf_only ? 'pdf_only' : sub.no_period ? 'no_period' : sub.result_page ? 'result_page' : sub.past ? 'all_past' : 'fetch_failed';
      }
    }
    res[r.id] = o; if (i % 50 === 0) console.error(i + '/' + rows.length);
  } }));
  fs.writeFileSync(OUT, JSON.stringify(res));
  const cnt = {}; for (const o of Object.values(res)) { const k = o.cls + (o.sub ? '/' + o.sub : ''); cnt[k] = (cnt[k] || 0) + 1; }
  console.log(JSON.stringify(cnt, null, 1));
})();
