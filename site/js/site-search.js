// サイト内をさがす（/search）。次の5つをまとめて、言葉でさがす。データは、検索欄に触れたときに初めて読む。
//   ページ（ガイド・資料・説明など）… data/site-search.json（scripts/tools/site-search.js が作る）
//   陳情・要望の項目 … js/search-index.js
//   募集中のパブリックコメント … data/pubcom/open.json
//   通った要望 … data/kaito-search.json
// 言葉は空白で区切り、すべてを含むものだけを出す。全角・半角、カタカナ・ひらがなの違いは無視する。
(() => {
  const form = document.getElementById('ss-form');
  const input = document.getElementById('ss-q');
  const out = document.getElementById('ss-results');
  const status = document.getElementById('ss-status');
  if (!form) return;
  const MAX = 10; // 種類ごとの最初の表示件数
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const safe = (u) => (/^https?:\/\//.test(u) ? u : '#');
  const place = (m) => { const [p, n] = String(m).split('/'); return n === '@' ? p : p + n; };
  const ymd = (d) => { const [y, m, dd] = String(d || '').split('-').map(Number); return y ? `${y}年${m}月${dd || ''}${dd ? '日' : ''}` : ''; };

  const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).catch(() => null);
  const script = (src) => new Promise((resolve) => {
    if (window.SEARCH_INDEX) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = s.onerror = () => resolve();
    document.head.append(s);
  });
  let data = null;
  let loading = null;
  const load = () => loading || (loading = Promise.all([
    json('/data/site-search.json'), script('/js/search-index.js'), json('/data/pubcom/open.json'), json('/data/kaito-search.json'),
  ]).then(([pages, , pubcom, kaito]) => {
    data = {
      pages: ((pages && pages.rows) || []).map(([u, t, d, h]) => ({ u, t, d, h, nt: norm(t), nd: norm(d), nh: h.map(([, x]) => norm(x)) })),
      items: (window.SEARCH_INDEX || []).map((a) => ({ ...a, head: norm(`${a.label} ${a.category || ''} ${a.words || ''}`), body: norm(a.text) })),
      pubcom: pubcom ? pubcom.items.map((i) => ({ ...i, n: norm(`${i.title} ${i.org} ${(i.field || []).join(' ')} ${i.type || ''}`) })) : null,
      kaito: kaito ? kaito.rows.map((r) => ({ r, n: norm(`${r[0]} ${r[1]} ${r[5] || ''}`) })) : null,
      asof: { kaito: kaito && kaito.asOf, pubcom: pubcom && pubcom.checked },
    };
  }));
  ['focus', 'pointerenter', 'touchstart'].forEach((ev) => input.addEventListener(ev, load, { once: true, passive: true }));

  const all = (words, s) => words.every((w) => s.includes(w));

  function pageHits(words) {
    return data.pages.map((p) => {
      const hh = p.nh.map((x, i) => (all(words, x) ? i : -1)).filter((i) => i >= 0);
      const hay = `${p.nt} ${p.nd} ${p.nh.join(' ')}`;
      if (!all(words, hay)) return null;
      const score = (all(words, p.nt) ? 10 : 0) + (hh.length ? 5 : 0) + (all(words, p.nd) ? 2 : 0) + words.filter((w) => p.nt.includes(w)).length;
      return { p, h: hh.length ? p.h[hh[0]] : null, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
  }
  const itemHits = (words) => data.items.filter((r) => all(words, `${r.head} ${r.body}`))
    .map((r) => ({ r, score: words.filter((w) => r.head.includes(w)).length })).sort((a, b) => b.score - a.score).map((x) => x.r);
  const pubcomHits = (words) => (data.pubcom || []).filter((i) => all(words, i.n));
  const kaitoHits = (words) => (data.kaito || []).filter((x) => all(words, x.n)).map((x) => x.r);

  function section(title, hits, make, more) {
    const sec = el('section', null, 'ss-sec');
    sec.append(el('h2', `${title}（${hits.length}件）`));
    if (!hits.length) { sec.append(el('p', '見つかりませんでした。', 'small')); return sec; }
    const ul = el('ul', null, 'ss-list');
    const draw = (n) => { ul.replaceChildren(...hits.slice(0, n).map(make)); };
    draw(MAX);
    sec.append(ul);
    if (hits.length > MAX) {
      const b = el('button', `残り${hits.length - MAX}件も見る`, 'btn btn-small');
      b.type = 'button';
      b.addEventListener('click', () => { draw(hits.length); b.remove(); });
      const p = el('p');
      p.append(b);
      sec.append(p);
    }
    if (more) sec.append(more);
    return sec;
  }
  const li = (href, title, meta, ext) => {
    const x = el('li');
    const a = el('a', title);
    a.href = href;
    if (ext) { a.target = '_blank'; a.rel = 'noopener'; }
    x.append(a);
    if (meta) x.append(el('span', meta, 'small ss-meta'));
    return x;
  };

  function render() {
    const q = input.value;
    const words = norm(q).split(/\s+/).filter(Boolean);
    const u = new URL(location.href);
    if (words.length) u.searchParams.set('q', q.trim()); else u.searchParams.delete('q');
    history.replaceState(null, '', u);
    if (!words.length) { out.replaceChildren(); status.textContent = '言葉を入れると、結果が出ます。'; return; }
    if (!data) { status.textContent = '読み込んでいます…'; load().then(render); return; }
    const secs = [];
    const items = itemHits(words);
    secs.push(section('陳情・要望の項目', items, (r) => li(`/${r.theme}/make?item=${encodeURIComponent(r.id)}`, r.label, `${r.themeName}／${r.category || 'そのほか'}　${r.scope === 'local' ? '自治体の取り組み' : '国へ意見書'}`)));
    secs.push(section('ページ（出し方ガイド・資料・説明など）', pageHits(words), ({ p, h }) => li(h && h[0] ? `${p.u}#${h[0]}` : p.u, p.t, h ? `「${h[1]}」の項目` : p.d.slice(0, 60))));
    if (data.pubcom) secs.push(section('募集中のパブリックコメント', pubcomHits(words), (i) => li(safe(i.url), i.title, `${i.org}　締切 ${ymd(i.deadline)}`, true), el('p', `${ymd(data.asof.pubcom)}時点の一覧です。`, 'small')));
    if (data.kaito) secs.push(section('通った要望（自治体の回答）', kaitoHits(words), (r) => li(safe(r[2]), r[1], `${place(r[0])}　${ymd(r[3])}`, true), el('p', `${ymd(data.asof.kaito)}時点。くわしくは「通った要望を探す」で絞り込めます。`, 'small')));
    status.textContent = `「${q.trim()}」の結果（種類ごとの件数は、見出しに出ています）`;
    out.replaceChildren(...secs);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); render(); });
  let t = null;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 200); });
  const q0 = new URL(location.href).searchParams.get('q');
  if (q0) { input.value = q0; load().then(render); }
})();
