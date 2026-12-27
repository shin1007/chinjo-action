// トップの「住んでいる地域」（任意）。地域を入れると、陳情・請願と要望書のカードに、その地域の扱いを1〜2行で出す。
// 入れた地域はこのブラウザ（localStorage の chinjo.myplace。/public-comment・/kaito と共通）にだけ置き、サーバーには送らない。
// 重いデータはトップでは読まない：入力欄を触るか、保存済みの地域があるときだけ、地域の部品と、その都道府県の分（data/pref/<番号>.js）を読む。
// 出すのは、公式サイト・議会事務局の回答で確かめた値だけ（機械で読み取っただけの値＝auto は出さない）。
// 「まだ調べていない（未確認）」と「調べたが公式の案内に書かれていなかった（不明＝INTAKE.unk の印）」は言い分ける。
(() => {
  const box = document.getElementById('topRegionBox');
  const bar = document.getElementById('topRegion');
  if (!box || !bar) return;
  const KEY = 'chinjo.myplace';
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.pref ? v : null; } catch (e) { return null; } };
  const el = (tag, text, attrs) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return Object.assign(e, attrs || {}); };
  const load = (src) => new Promise((ok) => { const s = el('script', null, { src }); s.onload = s.onerror = ok; document.head.append(s); });
  let ready = null;
  const deps = () => (ready ||= Promise.all(['/data/prefs.js', '/data/municipalities.js'].map(load))
    .then(() => Promise.all(['/js/my-place.js', '/js/pref-data.js'].map(load))));

  // ---- カードに出す文（確かめた値だけ）
  const ok = (v) => v === 'accept' || v === 'review';
  const sure = (d, f) => (d && d[f] && !(d.auto || []).includes(f) ? d[f] : null);
  const council = {
    review: (w) => `${w}で出せます。議会で話し合われます（審査）。`,
    distribute: (w) => `${w}で出せますが、議員に配られるだけで、議会では話し合われません。`,
    accept: (w) => `${w}で受け付けています。話し合われるかどうかは、確かめられていません。`,
    chair_hold: (w) => `${w}で出せます。議会で話し合うかどうかは、議長が決めます（議長預かり）。`,
    as_request: (w) => `${w}で出せますが、陳情ではなく「要望書」として扱われます。`,
    no: (w) => `${w}では受け付けていません。`,
  };
  const missing = (what, unk) => (unk ? `${what}は、調べましたが、公式の案内からは確かめられませんでした。` : `${what}は、まだ調べていません。`);
  const chinjoLines = (d, unk) => {
    const m = (sure(d, 'mail') || [])[0];
    const h = (sure(d, 'hand') || [])[0];
    const known = (v) => council[v];
    if (known(m) && known(h) && m === h) return [council[m]('郵送・持参')];
    const out = [];
    if (known(m)) out.push(council[m]('郵送'));
    else if (known(h)) out.push(missing('郵送の扱い', unk && !known(m)));
    if (known(h)) out.push(council[h]('持参'));
    else if (known(m)) out.push(missing('持参の扱い', false));
    return out.length ? out : [missing('郵送・持参の扱い', unk)];
  };
  const yoboLines = (d, unk) => {
    const f = (sure(d, 'form') || [])[0];
    const r = sure(d, 'reply');
    const out = [];
    if (ok(f)) out.push('フォームから出せます。');
    else if (f === 'no') out.push('フォームでは受け付けていません。');
    if (r === 'yes') out.push('回答をもらえると案内されています。');
    else if (r === 'no') out.push('個別の回答はしないと案内されています。');
    if (!out.length) return [missing('フォームの有無と、回答の有無', unk)];
    if (!(ok(f) || f === 'no')) out.unshift(missing('フォームの有無', unk));
    if (!(r === 'yes' || r === 'no')) out.push(missing('回答の有無', unk));
    return out;
  };

  let seq = 0; // 地域を続けて変えたとき、前の読み込みの結果で上書きしないための番号
  const paint = (place) => {
    const mine = ++seq;
    if (!window.MyPlace || !window.PrefData) return;
    const cards = document.querySelectorAll('.pillar-here');
    const put = (c, who, lines) => {
      c.textContent = '';
      c.append(el('b', who), ...lines.map((t) => el('span', t, { className: 'pillar-here-line' })));
      c.hidden = false;
    };
    if (!place) { cards.forEach((c) => { c.hidden = true; c.textContent = ''; }); return; }
    const M = (window.MUNICIPALITIES || {})[place.pref] || [];
    const key = place.muni ? M.find((m) => window.MyPlace.norm(place.pref, m) === window.MyPlace.norm(place.pref, place.muni)) : '';
    const name = place.muni ? (key || place.muni) : place.pref;
    if (place.muni && !key) { cards.forEach((c) => put(c, `${place.pref}${place.muni}の場合`, ['この地域は、サイトの一覧にありません。選び直してください。'])); return; }
    if (!place.muni) { // 都道府県だけでは、市区町村の議会・役所の扱いは言えない
      cards.forEach((c) => put(c, `${place.pref}の場合`, ['市区町村まで選ぶと、その市区町村の扱いが出ます。']));
      return;
    }
    window.PrefData.load([place.pref]).then(() => {
      if (mine !== seq) return;
      const I = window.INTAKE || {};
      const id = `${place.pref}/${key || place.muni}`;
      const unk = (I.unk || {})[id] || '';
      cards.forEach((c) => {
        const chinjo = c.dataset.here === 'chinjo';
        put(c, chinjo ? `${name}議会に、住んでいる人が出す場合` : `${name}の役所に出す場合`,
          chinjo ? chinjoLines((I.chinjo || {})[id], unk.includes('c')) : yoboLines((I.yobo || {})[id], unk.includes('y')));
      });
    });
  };

  // ---- 入力欄と「いま：○○（変える／消す）」
  const draw = (editing) => {
    const place = saved();
    box.textContent = '';
    bar.hidden = false;
    if (place && !editing) {
      const now = el('p', null, { className: 'top-region-now' });
      const btn = (t, f) => el('button', t, { type: 'button', className: 'top-region-btn', onclick: f });
      now.append('いま：', el('b', `${place.pref}${place.muni}`), btn('変える', () => draw(true)), btn('消す', async () => { await deps(); window.MyPlace.set(null); paint(null); draw(false); }));
      box.append(now);
      deps().then(() => paint(place));
      return;
    }
    const mount = (typed) => deps().then(() => {
      if (!window.MyPlace) return;
      box.textContent = '';
      box.id = 'topRegionBox';
      if (editing) {
        const cancel = el('button', 'やめる', { type: 'button', className: 'top-region-btn', onclick: () => { cancel.remove(); draw(false); } });
        box.after(cancel);
      }
      window.MyPlace.mountSearch(box, (p) => { paint(p); if (p) { const c = box.parentNode.querySelector('.top-region-btn'); if (c) c.remove(); setTimeout(() => draw(false), 0); } }, { quiet: true });
      const q = box.querySelector('input');
      if (q) { q.setAttribute('aria-labelledby', 'topRegionLabel'); if (typeof typed === 'string' && typed) { q.value = typed; q.dispatchEvent(new Event('input')); } q.focus(); }
    });
    // 最初は軽い見かけだけの入力欄。触ったときに、部品を読み込んで本物に差し替える
    const dummy = el('input', null, { type: 'search', id: 'topRegionBox-q', placeholder: '例：100-0001、新宿区、愛知県', autocomplete: 'off' });
    dummy.setAttribute('aria-labelledby', 'topRegionLabel');
    if (editing) { mount(); return; }
    let started = false;
    const start = () => { if (!started) { started = true; mount(dummy.value); } };
    dummy.addEventListener('focus', start);
    dummy.addEventListener('pointerdown', start);
    box.append(dummy);
  };
  draw(false);
})();
