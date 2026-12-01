// トップの「出す先の自治体から選ぶ」。自治体を先に決めてから、テーマを選んで作成画面へ進む（/<テーマ>/make?c=5桁のコード）。
// 自治体の一覧と読みのデータは重いので、開いたときに初めて読み込む
(() => {
  const box = document.getElementById('startCouncil');
  if (!box) return;
  const input = document.getElementById('scSearch');
  const hits = document.getElementById('scHits');
  const themes = document.getElementById('scThemes');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (src) => new Promise((ok, ng) => {
    if (document.querySelector(`script[src="${src}"]`)) { ok(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = ng;
    document.head.appendChild(s);
  });
  let ready;
  const prepare = () => (ready ||= ['/data/prefs.js', '/data/municipalities.js', '/data/muni-codes.js', '/data/kana.js', '/js/yomi.js', '/js/places.js']
    .reduce((p, src) => p.then(() => load(src)), Promise.resolve()));

  // 読みは郡名（「…グン」）を外して、町村の名前と同じ範囲にする（作成画面と同じ）
  const kanaOf = (pl) => {
    const kana = ((window.KANA || {})[pl.pref] || {})[pl.key] || '';
    return pl.gun && kana.includes('グン') ? kana.slice(kana.indexOf('グン') + 2) : kana;
  };
  const themeLinks = () => [...document.querySelectorAll('#themes .theme-list li:not(.theme-omakase) a')];

  function search() {
    const q = input.value.trim();
    themes.hidden = true;
    if (!q) { hits.innerHTML = ''; return; }
    const all = window.Places.all().filter((pl) => pl.code);
    const rank = (pl) => (pl.name === q ? 0 : pl.name.startsWith(q) ? 1 : 2);
    // 作成画面と同じく、そのまま当たるものがあればそれだけを、なければ打ち間違いを許して当たるものを出す
    const hit = window.Yomi.matcher(q);
    const scored = all.map((pl) => [pl, hit(pl.isPref ? pl.council : pl.name, kanaOf(pl))]);
    const top = Math.max(0, ...scored.map(([, s]) => s));
    const found = scored.filter(([, s]) => top && s === top).map(([pl]) => pl).map((pl, i) => [pl, rank(pl), i])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([pl]) => pl).slice(0, 30);
    hits.innerHTML = found.length
      ? found.map((pl) => `<button type="button" class="wz-chip" data-code="${esc(pl.code)}">${esc(pl.isPref ? pl.council : pl.name)}<small class="wz-n">${esc(pl.isPref ? '都道府県' : pl.pref)}</small></button>`).join('')
      : `<p class="wz-wide hint-sm">「${esc(q)}」に当てはまる自治体が見つかりません。「市」「町」を外す、ひらがなで読みを入れる（例：かまがや）と見つかることがあります。</p>`;
  }

  function pick(code) {
    const pl = window.Places.byCode(code);
    if (!pl) return;
    const name = pl.isPref ? pl.pref : `${pl.pref}${pl.name}`;
    themes.innerHTML = `<p><b>${esc(name)}</b>に出します。テーマを選んでください。</p>
      <ul class="theme-list">${themeLinks().map((a) => `<li><a href="${esc(a.getAttribute('href'))}?c=${esc(code)}">${esc(a.textContent)}</a></li>`).join('')}</ul>
      <p class="hint-sm">作成画面では、この自治体を選んだまま、求める内容を選ぶところから始まります。</p>`;
    themes.hidden = false;
    hits.querySelectorAll('[data-code]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.code === code)));
    themes.querySelector('a').focus({ preventScroll: true });
    themes.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  box.addEventListener('toggle', () => { if (box.open) prepare().then(() => input.focus()); });
  input.addEventListener('input', () => prepare().then(search));
  hits.addEventListener('click', (e) => { const b = e.target.closest('[data-code]'); if (b) pick(b.dataset.code); });
})();
