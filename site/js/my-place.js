// 「自分の自治体」：郵便番号、または都道府県・市区町村で選ぶ部品。/public-comment と /kaito が使う。
// 郵便番号の表は data/zip/<上3けた>.json。選んだ自治体は、この端末のブラウザ（localStorage）にだけ置き、サーバーには送らない。
// 使い方：MyPlace.mount(要素, (place) => …)。place は { pref, muni }（muni は空のこともある）か null
(() => {
  const KEY = 'chinjo.myplace';
  const el = (tag, text, attrs) => { const e = document.createElement(tag); if (text != null) e.textContent = text; Object.assign(e, attrs || {}); return e; };
  // 「愛知県 あま市」「斜里郡小清水町」などの表記ゆれを合わせるため、郡名と都道府県名を除いた市区町村名にする
  const norm = (pref, s) => String(s || '').replace(pref, '').replace(/[\s　]/g, '').replace(/^.+?郡/, '');
  const get = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null');
      return v && typeof v.pref === 'string' && v.pref ? { pref: v.pref, muni: typeof v.muni === 'string' ? v.muni : '' } : null;
    } catch (e) { return null; }
  };
  const save = (p) => { try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY); } catch (e) { /* 保存できなくても、この画面では使える */ } };
  // 案件の置き場所（県・市区町村）が、自分の自治体に当たるか
  const same = (place, pref, muni) => !!place && pref === place.pref && (!place.muni || muni === '@' || norm(pref, muni) === norm(pref, place.muni));
  const cache = {};
  const lookup = async (zip) => {
    const z = String(zip).replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    if (z.length !== 7) return null;
    const head = z.slice(0, 3);
    cache[head] ||= fetch(`/data/zip/${head}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    const v = (await cache[head])[z.slice(3)];
    if (!v) return null;
    const [pref, muni] = v.split('/');
    return { pref, muni: muni === '@' ? '' : muni };
  };

  const mount = (box, onChange) => {
    let place = get();
    box.textContent = '';
    box.className = `${box.className} my-place`.trim();
    const zip = el('input', null, { type: 'text', inputMode: 'numeric', autocomplete: 'postal-code', placeholder: '例：100-0001', maxLength: 9 });
    const pref = el('select'); pref.append(new Option('選ぶ', ''));
    Object.keys(window.MUNICIPALITIES || {}).forEach((p) => pref.append(new Option(p, p)));
    const muni = el('select'); muni.append(new Option('すべて', ''));
    const status = el('p', null, { className: 'hint-sm', role: 'status' });
    const forget = el('button', '保存した自治体を忘れる', { type: 'button', className: 'btn btn-small' });
    const fill = () => {
      muni.textContent = '';
      muni.append(new Option('すべて', ''));
      ((window.MUNICIPALITIES || {})[pref.value] || []).forEach((m) => muni.append(new Option(m, m)));
    };
    const show = () => {
      pref.value = place ? place.pref : '';
      fill();
      muni.value = place ? place.muni : '';
      if (place && muni.value !== place.muni) { // 表の市区町村名と書き方が違うとき（郡名の有無など）
        const m = [...muni.options].find((o) => o.value && norm(place.pref, o.value) === norm(place.pref, place.muni));
        if (m) muni.value = m.value;
      }
      status.textContent = place ? `いま：${place.pref}${place.muni}（この端末のブラウザに保存しています）` : '';
      forget.hidden = !place;
    };
    const set = (p) => { place = p; save(p); show(); onChange(place); };
    zip.addEventListener('input', async () => {
      const p = await lookup(zip.value);
      if (p) set(p);
      else if (zip.value.replace(/[^0-9０-９]/g, '').length >= 7) status.textContent = 'その郵便番号は見つかりませんでした。都道府県と市区町村を選んでください。';
    });
    pref.addEventListener('change', () => { fill(); set(pref.value ? { pref: pref.value, muni: '' } : null); });
    muni.addEventListener('change', () => set({ pref: pref.value, muni: muni.value }));
    forget.addEventListener('click', () => { zip.value = ''; set(null); });
    const row = (label, ctl) => { const l = el('label', label); l.append(ctl); return l; };
    const form = el('div', null, { className: 'find-card' });
    form.append(row('郵便番号', zip), row('都道府県', pref), row('市区町村', muni));
    box.append(form, status, forget);
    show();
    return place;
  };

  // ---- 1つの入力欄で選ぶ版（/public-comment）：郵便番号・都道府県名・市区町村名（漢字・かな）を入れると候補が出る ----
  let kanaLoading = null;
  const loadScript = (src) => new Promise((resolve) => {
    const sc = document.createElement('script');
    sc.src = src;
    sc.onload = sc.onerror = resolve;
    document.head.append(sc);
  });
  // 読みの表（kana.js）。ローマ字で探すときだけ、判定の部品（yomi.js）も読み込む
  const needKana = (roma) => {
    if (window.KANA && (!roma || window.Yomi)) return null;
    kanaLoading ||= window.KANA ? null : loadScript('/data/kana.js');
    return Promise.all([kanaLoading, roma && !window.Yomi ? loadScript('/js/yomi.js') : null]);
  };
  // 比べるときは、全角半角・カタカナ／ひらがな・空白の違いを無くす
  const fold = (s) => String(s || '').normalize('NFKC').replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s\u3000]/g, '').toLowerCase();
  // ローマ字（ヘボン式・訓令式どちらでも。少しの打ち間違いも許す）で入れたとき。読みの表は kana.js、判定は yomi.js の Yomi
  const isRoma = (q) => /^[a-zA-Zāīūēōâîûêô'\-\s]+$/.test(String(q || '').normalize('NFKC').trim()) && String(q).replace(/[^a-zA-Zāīūēōâîûêô]/g, '').length >= 2;
  const romaCandidates = (q) => {
    const Y = window.Yomi;
    const M = window.MUNICIPALITIES || {};
    const K = window.KANA || {};
    if (!Y) return [];
    const hit = Y.matcher(q.normalize('NFKC').replace(/\s+/g, ''));
    const head = Y.normalize(q.normalize('NFKC'));
    const startsWith = (kana) => !!kana && Y.normalize(Y.kanaToRoma(kana)).startsWith(head);
    const out = [];
    for (const p of Object.keys(M)) {
      const pk = (K[p] || {})['@'];
      const ps = hit(p, pk);
      if (ps) out.push({ pref: p, muni: '', label: `${p}（県内すべて）`, score: ps, rank: startsWith(pk) ? 0 : 1 });
      for (const m of M[p]) {
        const mk = (K[p] || {})[m];
        const ms = hit(m, mk);
        if (ms) out.push({ pref: p, muni: m, label: `${p} ${m}`, score: ms, rank: startsWith(mk) ? 0 : 1 });
      }
    }
    // そのまま当たるものがあればそれだけ。なければ打ち間違いを許して当たるもの
    const top = Math.max(0, ...out.map((c) => c.score));
    return out.filter((c) => c.score === top).sort((a, b) => a.rank - b.rank).slice(0, 12);
  };
  const candidates = (q) => {
    const k = fold(q);
    if (!k) return [];
    if (isRoma(q)) return romaCandidates(q);
    const M = window.MUNICIPALITIES || {};
    const K = window.KANA || {};
    const prefHit = [];
    const muniHit = [];
    for (const p of Object.keys(M)) {
      const pk = fold((K[p] || {})['@']);
      const pn = fold(p);
      if (pn.startsWith(k) || pn.replace(/[都道府県]$/, '').startsWith(k) || (pk && pk.startsWith(k))) prefHit.push({ pref: p, muni: '', label: `${p}（県内すべて）` });
      for (const m of M[p]) {
        const mn = fold(m);
        const mk = fold((K[p] || {})[m]);
        const whole = fold(p) + mn; // 「東京新宿」「東京都新宿区」のように、県名と続けて入れたとき
        const wholeK = pk && mk ? pk + mk : '';
        if (mn.includes(k) || (mk && mk.includes(k)) || whole.includes(k) || (wholeK && wholeK.includes(k))) {
          muniHit.push({ pref: p, muni: m, label: `${p} ${m}`, rank: mn.startsWith(k) || (mk && mk.startsWith(k)) ? 0 : 1 });
        }
      }
    }
    muniHit.sort((a, b) => a.rank - b.rank);
    return [...prefHit, ...muniHit].slice(0, 12);
  };

  const mountSearch = (box, onChange, opts) => {
    const quiet = !!(opts && opts.quiet); // 呼び出し側が「いま：…」を自分で出すとき（トップ）。保存と通知は同じ
    let place = get();
    let items = [];
    let active = -1;
    box.textContent = '';
    box.className = `${box.className} my-place`.trim();
    const input = el('input', null, { type: 'search', id: `${box.id || 'mp'}-q`, autocomplete: 'off', placeholder: '例：新宿区、横浜市、100-0001', role: 'combobox' });
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-autocomplete', 'list');
    const list = el('ul', null, { className: 'my-place-list', role: 'listbox', hidden: true });
    list.id = `${input.id}-list`;
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-label', '郵便番号、または自治体の名前（漢字・ひらがな・カタカナ・ローマ字）');
    const status = el('p', null, { className: 'hint-sm', role: 'status' });
    const forget = el('button', '選んだ地域を忘れる', { type: 'button', className: 'btn btn-small' });
    const wrap = el('div', null, { className: 'my-place-search' });
    wrap.append(input, list);
    const show = () => {
      status.textContent = place && !quiet ? `いま：${place.pref}${place.muni}（この端末のブラウザに保存しています）` : '';
      forget.hidden = !place || quiet;
    };
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
    const paint = () => {
      list.textContent = '';
      items.forEach((c, n) => {
        const li = el('li', c.label, { role: 'option', id: `${list.id}-${n}` });
        li.setAttribute('aria-selected', String(n === active));
        li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(c); });
        list.append(li);
      });
      list.hidden = !items.length;
      input.setAttribute('aria-expanded', String(!!items.length));
      if (active >= 0) input.setAttribute('aria-activedescendant', `${list.id}-${active}`); else input.removeAttribute('aria-activedescendant');
    };
    const set = (p) => { place = p; save(p); show(); onChange(place); };
    const choose = (c) => { input.value = ''; items = []; close(); set({ pref: c.pref, muni: c.muni }); };
    const update = async () => {
      const raw = input.value.trim();
      const digits = raw.normalize('NFKC').replace(/[-\s]/g, '');
      if (/^\d+$/.test(digits)) { // 郵便番号
        items = [];
        if (digits.length === 7) {
          const p = await lookup(digits);
          if (p) { input.value = ''; close(); set(p); return; }
          status.textContent = 'その郵便番号は見つかりませんでした。自治体の名前でも探せます。';
        } else status.textContent = place && !quiet ? `いま：${place.pref}${place.muni}` : '郵便番号は7けたで入れてください。';
        paint();
        return;
      }
      show();
      if (raw) await needKana(isRoma(raw)); // ひらがな・カタカナ・ローマ字で探すときに、読みの表を読み込む
      items = candidates(input.value);
      active = -1;
      if (raw && !items.length) status.textContent = '当てはまる自治体がありません。';
      paint();
    };
    input.addEventListener('input', update);
    input.addEventListener('focus', () => { if (input.value.trim()) update(); else needKana(); });
    input.addEventListener('blur', () => setTimeout(close, 120));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        paint();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items.length) choose(items[active >= 0 ? active : 0]);
      } else if (e.key === 'Escape') close();
    });
    forget.addEventListener('click', () => { input.value = ''; items = []; close(); set(null); });
    box.append(wrap, status, forget);
    show();
    return place;
  };
  window.MyPlace = { mount, mountSearch, get, set: save, same, norm, candidates };
})();
