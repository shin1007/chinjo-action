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
  window.MyPlace = { mount, get, set: save, same, norm };
})();
