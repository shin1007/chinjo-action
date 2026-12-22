// 通った要望を探す（/kaito）。site/data/kaito-search.json（scripts/intake/kaito-result.js が書き出す）を読み、
// 都道府県・回答の結果・言葉で絞って出す（#726）
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const LABEL = { reflected: '反映した', considering: '検討する', noted: '参考にする', not_reflected: 'できない・予定はない' };
  const PAGE = 50;
  const place = (m) => { const [p, n] = m.split('/'); return n === '@' ? p : p + n; };
  const date = (d) => { if (!d) return ''; const [y, mo, dd] = d.split('-').map(Number); return dd ? `${y}年${mo}月${dd}日` : `${y}年${mo}月`; };
  const safeUrl = (u) => (/^https?:\/\//.test(u) ? u : '#');
  let rows = [];
  let shown = 0;
  let hits = [];
  let myPlace = null; // 自分の自治体（この端末に保存したもの）

  $('ks-form').addEventListener('submit', (e) => e.preventDefault());
  (window.PREFS || []).forEach((p) => $('ks-pref').append(new Option(p, p)));

  function card(r) {
    const [muni, title, url, d, result, quote, checked] = r;
    const li = el('li', null, 'ks-item');
    const top = el('p', null, 'ks-meta small');
    top.append(el('b', place(muni)), ` ${date(d)} `, el('span', LABEL[result] || '', `ks-badge ks-${result}`));
    if (checked) top.append(' ', el('span', '確かめた', 'ks-badge'));
    const a = el('a', title);
    a.href = safeUrl(url);
    a.target = '_blank';
    a.rel = 'noopener';
    const h = el('p', null, 'ks-title');
    h.append(a);
    li.append(top, h);
    if (quote) li.append(el('blockquote', quote, 'ks-quote small'));
    return li;
  }

  function more() {
    const list = $('ks-list');
    hits.slice(shown, shown + PAGE).forEach((r) => list.append(card(r)));
    shown = Math.min(hits.length, shown + PAGE);
    $('ks-more').hidden = shown >= hits.length;
  }

  function render() {
    const pref = $('ks-pref').value;
    const result = $('ks-result').value;
    const words = $('ks-q').value.trim().split(/[\s　]+/).filter(Boolean);
    $('ks-mine').disabled = !myPlace;
    const mine = $('ks-mine').checked && myPlace;
    hits = rows.filter((r) => (!pref || r[0].startsWith(pref + '/')) && (!mine || MyPlace.same(myPlace, ...r[0].split('/'))) && (!result || r[4] === result)
      && words.every((w) => r[0].includes(w) || r[1].includes(w) || r[5].includes(w)));
    $('ks-list').textContent = '';
    shown = 0;
    $('ks-count').textContent = hits.length ? `${hits.length.toLocaleString('ja-JP')}件` : '見つかりませんでした。条件をゆるめてみてください。';
    more();
  }

  fetch('/data/kaito-search.json').then((r) => r.json()).then((d) => {
    rows = d.rows;
    const [y, m, dd] = (d.asOf || '').split('-').map(Number);
    $('ks-asof').textContent = y ? `${y}年${m}月${dd}日に回答のページを開いて判定したもの（全${rows.length.toLocaleString('ja-JP')}件）` : '';
    const q = new URLSearchParams(location.search);
    if (q.get('pref')) $('ks-pref').value = q.get('pref');
    if (q.get('q')) $('ks-q').value = q.get('q');
    ['ks-pref', 'ks-result'].forEach((id) => $(id).addEventListener('change', render));
    $('ks-q').addEventListener('input', render);
    myPlace = MyPlace.mount($('ks-place'), (pl) => { myPlace = pl; $('ks-mine').checked = !!pl; render(); });
    $('ks-mine').checked = !!myPlace && q.get('mine') !== '0';
    if (myPlace) $('ks-mineBox').open = true; // 自治体を選んでいるときは、絞り込みの欄を開いておく
    $('ks-mine').addEventListener('change', render);
    $('ks-more').addEventListener('click', more);
    render();
  }).catch(() => { $('ks-asof').textContent = '読み込めませんでした。時間をおいて開き直してください。'; });
})();
