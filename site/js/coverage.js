// 人口カバー率（/coverage）。site/data/coverage.json（node scripts/intake/intake.js coverage で作る）を読んで表と一覧を出す
(() => {
  const $ = (id) => document.getElementById(id);
  const pct = (x) => (x.total ? (100 * x.pop / x.total) : 0).toFixed(1);
  const fmt = (n) => n.toLocaleString('ja-JP');
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

  fetch('/data/coverage.json').then((r) => r.json()).then((d) => {
    const [y, m, dd] = d.asOf.split('-').map(Number);
    $('cov-asof').textContent = `${y}年${m}月${dd}日時点（人口は${d.population_as_of.slice(0, 4)}年1月1日時点）`;
    renderTable(d.kinds, d.detail);
    setupList(d.rows, d.prefs);
  }).catch(() => { $('cov-asof').textContent = '読み込めませんでした。時間をおいて開き直してください。'; });

  fetch('/data/verify-summary.json').then((r) => r.json()).then((v) => {
    const [y, m, dd] = v.checked_at.split('-').map(Number);
    $('cov-verify').textContent = `出典の照合（${y}年${m}月${dd}日）：根拠にした公式サイトのページ ${v.total.toLocaleString('ja-JP')} 件のうち、${v.ok.toLocaleString('ja-JP')} 件で根拠を確かめました。一文が見つからなかったもの ${v.missing} 件・ページを開けなかったもの ${v.unreachable} 件は、調べ直しています。毎月と、議員の改選のあとに確かめ直します。`;
  }).catch(() => {});

  function cell(x) {
    const td = el('td');
    // バーは％と同じ情報なので出さない。％（人口で見た割合）を大きく、自治体の数を小さく
    td.append(el('b', `${pct(x)}%`), el('br'), el('span', `${fmt(x.n)} / ${fmt(x.of)}`, 'small'));
    return td;
  }
  function renderTable(k, detail) {
    const t = el('table', null, 'cost-table');
    const h = el('tr'); ['', '都道府県', '市区町村'].forEach((s) => h.append(el('th', s)));
    t.append(el('thead')); t.tHead.append(h);
    const b = el('tbody');
    // 「いずれかの出し方を確認済み」は、持参・郵送・メール・フォーム・FAX のどれか1つでも確かめた数。郵送・フォーム・回答は別に数える（detail）
    const D = detail || {};
    const dcell = (lv, kind, f) => (D[lv] && D[lv][kind] && D[lv][kind][f] ? cell(D[lv][kind][f]) : el('td', '－'));
    const rows = [
      ['陳情（議会）：いずれかの出し方を確認済み', 'chinjo', 'known'], ['陳情（議会）：郵送の扱いを確認済み', 'chinjo', 'mail', 1], ['陳情（議会）：フォーム・電子申請の扱いを確認済み', 'chinjo', 'form', 1], ['陳情（議会）：結果通知の有無を確認済み', 'chinjo', 'reply', 1], ['陳情（議会）：案内ページはある', 'chinjo', 'page'],
      ['要望（首長）：いずれかの出し方を確認済み', 'yobo', 'known'], ['要望（首長）：郵送の扱いを確認済み', 'yobo', 'mail', 1], ['要望（首長）：フォーム・電子申請の扱いを確認済み', 'yobo', 'form', 1], ['要望（首長）：回答の有無を確認済み', 'yobo', 'reply', 1], ['要望（首長）：案内ページはある', 'yobo', 'page'],
      ['パブリックコメントのページ', 'pubcom', 'page'],
    ];
    for (const [label, kind, lv, det] of rows) {
      const tr = el('tr');
      if (det) tr.append(el('th', label), dcell('pref', kind, lv), dcell('municipality', kind, lv));
      else tr.append(el('th', label), cell(k.pref[kind][lv]), cell(k.municipality[kind][lv]));
      b.append(tr);
    }
    t.append(b);
    $('cov-table').replaceChildren(t);
  }

  // わからないこと。状態は3つに分ける（利用者に調べてもらうものはない）：
  //   運営が調査中（まだ調べていない）／公式案内に記載なし（調べたが公式の案内に書かれていなかった・足りなかった）／自治体へ照会中（質問して回答を待っている。site/data/asked.js）
  const askedC = new Set(window.ASKED || []);
  const askedY = new Set(window.ASKED_Y || []);
  const ST = { todo: '運営が調査中', none: '公式案内に記載なし', asked: '自治体へ照会中' };
  function unknowns(r) {
    const out = [];
    const n = r[5] || '';
    const add = (k, what, none, asked) => out.push({ k, what, st: asked ? 'asked' : none ? 'none' : 'todo' });
    if (r[2] === 0) add('c', '陳情：案内ページ', n.includes('c'), askedC.has(r[0]));
    else if (r[2] === 1) add('c', '陳情：出し方', n.includes('c'), askedC.has(r[0]));
    if (r[3] === 0) add('y', '要望：案内ページ', n.includes('y'), askedY.has(r[0]));
    else if (r[3] === 1) add('y', '要望：出し方', n.includes('y'), askedY.has(r[0]));
    if (!r[4]) add('p', 'パブコメ：一覧のページ', false, false);
    return out;
  }

  function setupList(rows, prefs) {
    const prefSel = $('cov-pref');
    const stSel = $('cov-state');
    for (const p of prefs) prefSel.append(new Option(p, p));
    const q = new URLSearchParams(location.search);
    if (q.get('pref')) prefSel.value = q.get('pref');
    let shown = 50;
    const draw = () => {
      const pref = prefSel.value;
      const st = stSel.value;
      const inPref = rows.filter((r) => !pref || r[0].startsWith(pref + '/'));
      const withU = inPref.map((r) => [r, unknowns(r)]).filter(([, us]) => us.length);
      const cnt = { todo: 0, none: 0, asked: 0 };
      for (const [, us] of withU) for (const u of us) cnt[u.st] += 1;
      const list = withU.filter(([, us]) => !st || us.some((u) => u.st === st));
      $('cov-count').textContent = `わからないことがある自治体：${withU.length} 件。うち、運営が調査中 ${cnt.todo} 項目・公式案内に記載なし ${cnt.none} 項目・自治体へ照会中 ${cnt.asked} 項目（項目は、陳情・要望・パブコメの別に数えています）。表示は${list.length}件で、人口の多い順です。`;
      const tb = $('cov-list').tBodies[0]; tb.replaceChildren();
      for (const [r, us] of list.slice(0, shown)) {
        const [pf, nm] = r[0].split('/');
        const name = nm === '@' ? pf : `${pf} ${nm}`;
        const tr = el('tr');
        const td0 = el('td', null, 'small');
        us.filter((u) => !st || u.st === st).forEach((u, j) => { if (j) td0.append(el('br')); td0.append(`${u.what}（${ST[u.st]}）`); });
        tr.append(el('td', name), el('td', fmt(r[1])), td0);
        tb.append(tr);
      }
      $('cov-more').hidden = list.length <= shown;
      const rest = list.length - shown;
      $('cov-more').textContent = `もっと見る（あと${fmt(Math.max(rest, 0))}件。次の${Math.min(100, Math.max(rest, 0))}件を出します）`;
    };
    prefSel.addEventListener('change', () => { shown = 50; draw(); });
    stSel.addEventListener('change', () => { shown = 50; draw(); });
    $('cov-more').addEventListener('click', () => { shown += 100; draw(); });
    draw();
  }
})();
