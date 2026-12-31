/* global module */
// トップの「住んでいる地域」（任意）。地域を入れると、4枚のカードに、その地域の扱いを1〜2行で出す。
// 入れた地域はこのブラウザ（localStorage の chinjo.myplace。/public-comment・/kaito と共通）にだけ置く。入力した内容そのものはサーバーに送らない（地域のデータファイルの読み込みは起きる）。
// 重いデータはトップでは読まない：入力欄を触るか、保存済みの地域があるときだけ、地域の部品と、その都道府県の分（data/pref/<番号>.js。議員名簿の有無も入っている）と、
// 募集中の締切だけの軽い一覧（data/pubcom/counts.json。scripts/intake/pubcom-db.js が作る）を読む。open.json・roster.json の本体は読まない。
// 出すのは、公式サイト・議会事務局の回答で確かめた値だけ（機械で読み取っただけの値＝auto は出さない）。
// 「まだ調べていない（未確認）」と「調べたが公式の案内に書かれていなかった（不明＝INTAKE.unk の印）」は言い分ける。
// ---- カードに出す文（確かめた値だけ）。画面に依らない部分なので、テスト（test/top-region.test.js）からも読める
const TopRegionText = (() => {
  const ok = (v) => v === 'accept' || v === 'review';
  const sure = (d, f) => (d && d[f] && !(d.auto || []).includes(f) ? d[f] : null);
  const council = {
    review: (w) => `${w}で出せます。議会で話し合われます（審査）。`,
    distribute: (w) => `${w}で出せますが、原則として議員に配られるだけで、議会では話し合われません。`,
    accept: (w) => `${w}で受け付けています。話し合われるかどうかは、確かめられていません。`,
    chair_hold: (w) => `${w}で出せますが、原則として議会では話し合われず、議長が預かる（議長預かり）扱いになります。議長が必要と認めたものだけ取り上げる議会もあります。`,
    as_request: (w) => `${w}で出せますが、議会では話し合われず、陳情ではなく「要望書」として扱われます。`,
    no: (w) => `${w}では受け付けていません。`,
  };
  // 調べたが載っていなかった（unk）と、まだ調べていない（未確認）を言い分ける。
  // unk は自治体ぜんたいの印で、項目ごとの根拠ではない。片方だけ欠けているときは、どちらとも言わず「まだ確かめられていません」にする。
  const missing = (what, unk) => (unk ? `${what}は、調べましたが、公式の案内からは確かめられませんでした。` : `${what}は、まだ調べていません。`);
  const partial = (what) => `${what}は、このサイトではまだ確かめられていません。`;
  const chinjoLines = (d, unk) => {
    const m = (sure(d, 'mail') || [])[0];
    const h = (sure(d, 'hand') || [])[0];
    const known = (v) => council[v];
    if (known(m) && known(h) && m === h) return [council[m]('郵送・持参')];
    const out = [];
    if (known(m)) out.push(council[m]('郵送'));
    else if (known(h)) out.push(partial('郵送の扱い'));
    if (known(h)) out.push(council[h]('持参'));
    else if (known(m)) out.push(partial('持参の扱い'));
    return out.length ? out : [missing('郵送・持参の扱い', unk)];
  };
  const yoboLines = (d, unk) => {
    const f = (sure(d, 'form') || [])[0];
    const r = sure(d, 'reply');
    const out = [];
    if (ok(f)) out.push('フォームから出せます。');
    else if (f === 'no') out.push('フォームでは受け付けていません。');
    if (r === 'yes') out.push('回答をもらえると案内されています（条件は、各自治体の案内でご確認ください）。');
    else if (r === 'no') out.push('個別の回答はしないと案内されています。');
    if (!out.length) return [missing('フォームの有無', unk), partial('回答の有無')]; // 回答の有無まで「調べた」とは言えない（unk は出し方の記載がなかったという印）
    if (!(ok(f) || f === 'no')) out.unshift(partial('フォームの有無'));
    if (!(r === 'yes' || r === 'no')) out.push(partial('回答の有無'));
    return out;
  };
  // パブコメ：締切が today 以降の件数だけ数える。0件のときは、国・都道府県の募集があることを添える（このサイトで見つけた分、と断る）
  const pubcomLines = (c, { pref, muni, today, name, norm = (x) => x }) => {
    if (!c) return ['募集の件数を読み込めませんでした。時間をおいて、もう一度お試しください。'];
    const n = (a) => (a || []).filter((d) => d >= today).length;
    const K = n(c.nat);
    const O = n(c.oth); // 独立行政法人など（/public-comment の「その他」）。国とは分けて数える
    const P = n(c.pref && c.pref[pref]);
    const rows = (c.muni && c.muni[pref]) || {};
    const parts = (xs) => xs.filter(([, v]) => v).map(([t, v]) => `${t}${v}件`).join('、');
    const [, m, d] = String(c.checked || '').split('-').map(Number);
    const stamp = `${m ? `${m}月${d}日に確認した分です。` : ''}このサイトで見つけた分だけで、すべてとは限りません。`;
    const out = [];
    if (!muni) {
      const S = Object.values(rows).reduce((a, v) => a + n(v), 0);
      const t = parts([[`${pref}の募集`, P], [`${pref.slice(-1)}内の市区町村の募集`, S], ['国の募集', K], ['独立行政法人などの募集', O]]);
      out.push(t ? `いま、${t}が見つかっています。` : `${pref}の募集は、このサイトでは、いまは見つかっていません。`);
    } else {
      const k = Object.keys(rows).find((x) => x === muni || norm(x) === norm(muni));
      const N = k ? n(rows[k]) : 0;
      const more = parts([['国の募集', K], ['独立行政法人などの募集', O], [`${pref}の募集`, P]]);
      if (N) { out.push(`${name}の募集が${N}件あります。`); if (more) out.push(`ほかに、${more}があります。`); }
      else { out.push(`${name}の募集は、このサイトでは、いまは見つかっていません。`); if (more) out.push(`国や都道府県の募集はあります：${more}。`); }
    }
    return [...out, stamp];
  };
  // 議員への手紙：公式の議員名簿ページが、見つかっている（1）・探したが見つかっていない（0）・まだ探していない（なし）
  const letterLines = (v, name) => {
    const what = `${name}議会の議員名簿（議員の名前が載った一覧）の公式ページは`;
    if (v === 1) return [`${what}、見つかっています。`];
    if (v === 0) return [`${what}、探しましたが、まだ見つけられていません（調査中）。`];
    return [`${what}、まだ探していません。`];
  };
  // 地域を入れたあと、4枚のカードの上に出す1行の要約（市区町村まで選んだとき）。確かめた値だけ。細かい言い分けはカードのほうに出す
  const summaryLine = ({ name, chinjo, yobo, unk = '', cnt, pref, muni, today, norm = (x) => x }) => {
    const m = (sure(chinjo, 'mail') || [])[0];
    const h = (sure(chinjo, 'hand') || [])[0];
    const ways = [m && m !== 'no' && council[m] ? '郵送' : '', h && h !== 'no' && council[h] ? '持参' : ''].filter(Boolean);
    const odd = [m, h].some((v) => ['distribute', 'chair_hold', 'as_request'].includes(v));
    let c;
    if (ways.length) c = `陳情は${ways.join('・')}で出せます${odd ? '（原則として議会では話し合われません）' : ''}`;
    else if (m === 'no' || h === 'no') c = '陳情は受け付けていません';
    else c = unk.includes('c') ? '陳情の扱いは、公式の案内に載っていません' : '陳情の扱いは、まだ確かめられていません';
    const f = (sure(yobo, 'form') || [])[0];
    const y = ok(f) ? '要望書はフォームから出せます' : f === 'no' ? '要望書はフォームでは受け付けていません' : '要望書のフォームの有無は、まだ確かめられていません';
    const parts = [c, y];
    if (cnt) {
      const rows = (cnt.muni && cnt.muni[pref]) || {};
      const k = Object.keys(rows).find((x) => x === muni || norm(x) === norm(muni));
      const n = (a) => (a || []).filter((d) => d >= today).length;
      parts.push(`パブコメは、${name}${k ? n(rows[k]) : 0}件・国${n(cnt.nat)}件が募集中`);
    }
    return `${name}の場合：${parts.join('。')}。`;
  };
  return { chinjoLines, yoboLines, pubcomLines, letterLines, summaryLine };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TopRegionText;

if (typeof document !== 'undefined') (() => {
  const { chinjoLines, yoboLines, pubcomLines, letterLines, summaryLine } = TopRegionText;
  const box = document.getElementById('topRegionBox');
  const bar = document.getElementById('topRegion');
  const summary = document.getElementById('topRegionSummary');
  const sample = document.getElementById('topRegionSample');
  const status = document.getElementById('topRegionStatus'); // 読み上げ用（カードは<a>の中なので、そこには aria-live を置かない）
  if (!box || !bar) return;
  const KEY = 'chinjo.myplace';
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v.pref === 'string' && v.pref && (v.muni == null || typeof v.muni === 'string') ? { pref: v.pref, muni: v.muni || '' } : null; } catch (e) { return null; } };
  const el = (tag, text, attrs) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return Object.assign(e, attrs || {}); };
  const load = (src) => new Promise((ok) => { const s = el('script', null, { src }); s.onload = s.onerror = ok; document.head.append(s); });
  let ready = null;
  const deps = () => (ready ||= Promise.all(['/data/prefs.js', '/data/municipalities.js'].map(load))
    .then(() => Promise.all(['/js/my-place.js', '/js/pref-data.js'].map(load))));

  let counts;
  const loadCounts = () => (counts ||= fetch('/data/pubcom/counts.json').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).catch(() => { counts = undefined; return null; })); // 失敗は覚えない（選び直したら取り直す）
  const todayStr = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const say = (t) => { if (status) status.textContent = t; };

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
    if (summary) { summary.hidden = true; summary.textContent = ''; }
    if (sample) sample.hidden = Boolean(place); // 入れたあとは、見本のかわりに実際の結果を出す
    if (!place) { cards.forEach((c) => { c.hidden = true; c.textContent = ''; }); say(''); return; }
    const M = (window.MUNICIPALITIES || {})[place.pref] || [];
    const key = place.muni ? M.find((m) => window.MyPlace.norm(place.pref, m) === window.MyPlace.norm(place.pref, place.muni)) : '';
    const name = place.muni ? (key || place.muni) : place.pref;
    if (place.muni && !key) { cards.forEach((c) => put(c, `${place.pref}${place.muni}の場合`, ['この地域は、サイトの一覧にありません。選び直してください。'])); say('この地域は、サイトの一覧にありません。選び直してください。'); return; }
    // 都道府県だけでは、市区町村の議会・役所の扱いは言えない（パブコメの件数だけは県の分が言える）
    Promise.all([window.PrefData.load([place.pref]), loadCounts()]).then(([, cnt]) => {
      if (mine !== seq) return;
      const I = window.INTAKE || {};
      const id = `${place.pref}/${key || place.muni}`;
      const unk = (I.unk || {})[id] || ''; // c＝陳情・y＝要望で「調べたが載っていなかった」。t＝専用ページ未確認だけ（これは未確認のまま）
      const ask = '市区町村まで選ぶと、その市区町村の扱いが出ます。';
      const norm = (x) => window.MyPlace.norm(place.pref, x);
      cards.forEach((c) => {
        const k = c.dataset.here;
        if (k === 'pubcom') put(c, place.muni ? `${name}で、いま意見を出せる募集` : `${place.pref}の場合`, pubcomLines(cnt, { pref: place.pref, muni: key, today: todayStr(), name, norm }));
        else if (!place.muni) put(c, `${place.pref}の場合`, [ask]);
        else if (k === 'chinjo') put(c, `${name}議会に、住んでいる人が陳情を出す場合`, chinjoLines((I.chinjo || {})[id], unk.includes('c')));
        else if (k === 'iken') put(c, `${name}の役所に、住んでいる人が出す場合`, yoboLines((I.yobo || {})[id], unk.includes('y')));
        else if (k === 'letter') put(c, `${name}議会の議員に手紙を出す場合`, letterLines((window.ROSTER || {})[id], name));
      });
      if (summary && place.muni) {
        summary.textContent = summaryLine({ name, chinjo: (I.chinjo || {})[id], yobo: (I.yobo || {})[id], unk, cnt, pref: place.pref, muni: key, today: todayStr(), norm });
        summary.hidden = false;
      }
      say(`「${place.pref}${place.muni}」の場合の扱いを、下の4つの方法の中に表示しました。`);
    });
  };

  // ---- 入力欄と「いま：○○（変える／消す）」
  const LABEL = '郵便番号、または自治体の名前（漢字・ひらがな・カタカナ・ローマ字）'; // 部品（my-place.js）の入力欄と同じ。見出しの文は aria-describedby で添える
  const draw = (editing) => {
    const place = saved();
    box.textContent = '';
    bar.hidden = false;
    if (place && !editing) {
      const now = el('p', null, { className: 'top-region-now' });
      const btn = (t, f) => el('button', t, { type: 'button', className: 'top-region-btn', onclick: f });
      now.append('いま：', el('b', `${place.pref}${place.muni}`), btn('変える', () => draw(true)), btn('消す', () => { try { localStorage.removeItem(KEY); } catch (e) { /* 保存できない環境では何もしない */ } paint(null); draw(false); }));
      box.append(now);
      deps().then(() => paint(place));
      return;
    }
    const mount = (dummyBox, composing) => deps().then(() => (composing && composing.on ? new Promise((r) => { const f = () => { dummyBox.removeEventListener('compositionend', f); dummyBox.removeEventListener('blur', f); r(); }; dummyBox.addEventListener('compositionend', f); dummyBox.addEventListener('blur', f); }) /* 変換が確定しないまま離れても、待ち続けない */ : 0)).then(() => {
      if (!window.MyPlace) return;
      const typed = dummyBox ? dummyBox.value : ''; // 読み込みが終わった時点で読む（読み込み中に打った文字を落とさない）。変換中なら確定まで待つ
      const hadFocus = !dummyBox || document.activeElement === dummyBox; // 読み込み中に別の所へ移っていたら、フォーカスを奪い返さない
      box.textContent = '';
      box.id = 'topRegionBox';
      if (editing) {
        const cancel = el('button', 'やめる', { type: 'button', className: 'top-region-btn', onclick: () => { cancel.remove(); draw(false); } });
        box.after(cancel);
      }
      window.MyPlace.mountSearch(box, (p) => { paint(p); if (p) { const c = box.parentNode.querySelector('.top-region-btn'); if (c) c.remove(); setTimeout(() => draw(false), 0); } }, { quiet: true });
      const q = box.querySelector('input');
      if (q) { q.setAttribute('aria-describedby', 'topRegionLabel'); if (typed) { q.value = typed; q.dispatchEvent(new Event('input')); } if (hadFocus) q.focus(); }
    });
    // 最初は軽い見かけだけの入力欄。触ったときに、部品を読み込んで本物に差し替える
    const dummy = el('input', null, { type: 'search', id: 'topRegionBox-q', placeholder: '例：新宿区、横浜市、100-0001', autocomplete: 'off' });
    dummy.setAttribute('aria-label', LABEL);
    dummy.setAttribute('aria-describedby', 'topRegionLabel');
    if (editing) { mount(); return; }
    const composing = { on: false };
    dummy.addEventListener('compositionstart', () => { composing.on = true; });
    dummy.addEventListener('compositionend', () => { composing.on = false; });
    let started = false;
    const start = () => { if (!started) { started = true; mount(dummy, composing); } };
    dummy.addEventListener('focus', start);
    dummy.addEventListener('pointerdown', start);
    box.append(dummy);
  };
  draw(false);
})();
