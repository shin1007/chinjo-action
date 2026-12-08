// トップページの各機能で共通に使う小さな道具（通知・コピー・印刷・日付）。
window.Common = (() => {
  // 未入力の名前・住所などを表す空欄。印刷時は下線になる
  const BLANK_TEXT = '＿＿＿＿＿＿';

  let timer;
  function flash(msg, ms = 1800) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (t.hidden = true), ms);
  }

  // コピーできたかを返す（失敗時は利用者に手動でのコピーを案内する）
  async function copy(text, msg = 'コピーしました') {
    try {
      await navigator.clipboard.writeText(text);
      flash(msg);
      return true;
    } catch {
      flash('コピーできませんでした。文章を長押し（またはCtrl+A）で選んでコピーしてください。', 4000);
      return false;
    }
  }

  // 本文にも属性の値にも使えるよう、引用符もエスケープする
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 1つの文書を1ページ以上として印刷する
  function printTexts(texts) {
    let area = document.getElementById('printArea');
    if (!area) {
      area = document.createElement('div');
      area.id = 'printArea';
      document.body.appendChild(area);
    }
    area.innerHTML = texts.map((t) => `<section class="print-doc">${esc(t.trim())
      .replaceAll(BLANK_TEXT, '<span class="blank"></span>')}</section>`).join('');
    window.print();
  }

  // 議会に出す文書は令和で書く
  // 端末の時計の設定（海外の時間帯など）によらず、日本時間の今日にする
  function jstToday() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(new Date()).map((x) => [x.type, Number(x.value)]));
    return { y: p.year, m: p.month, d: p.day };
  }
  // 文書の日付は空けておき、出す日に手書きで書き入れてもらう
  const DATE_BLANK = '令和　　年　　月　　日';
  function reiwaToday() {
    const { y, m, d } = jstToday();
    return `令和${y - 2018 === 1 ? '元' : y - 2018}年${m}月${d}日`;
  }

  // 差出人（陳情者）の住所・氏名。陳情書と郵送用ラベルで共通に使い、この端末のブラウザの中にだけ残す
  const SENDER_KEY = 'chinjo-sender';
  const SENDER_FIELDS = ['zip', 'address', 'name', 'tel'];
  function sender() {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(SENDER_KEY)) || {}; } catch { /* 読めなければ空 */ }
    return Object.fromEntries(SENDER_FIELDS.map((k) => [k, String(v[k] || '')]));
  }
  // 覚えておくかどうかは利用者が選べる（初めは覚えない）。選んだことだけを残す。
  // 以前の版（初めは覚える）で住所・氏名が残っている端末は、断っていなければそのまま覚える
  const SENDER_ON_KEY = 'chinjo-sender-on';
  const SENDER_OFF_KEY = 'chinjo-sender-off';
  function remembers() {
    try {
      if (localStorage.getItem(SENDER_OFF_KEY) === '1') return false;
      return localStorage.getItem(SENDER_ON_KEY) === '1' || localStorage.getItem(SENDER_KEY) !== null;
    } catch { return false; }
  }
  function setRemember(on, v) {
    try {
      if (on) { localStorage.removeItem(SENDER_OFF_KEY); localStorage.setItem(SENDER_ON_KEY, '1'); saveSender(v || {}); } else { localStorage.removeItem(SENDER_ON_KEY); localStorage.setItem(SENDER_OFF_KEY, '1'); forgetSender(); }
    } catch { /* 覚えられない環境では、この画面の間だけ使う */ }
  }
  function saveSender(v) {
    if (!remembers()) return;
    try { localStorage.setItem(SENDER_KEY, JSON.stringify(v)); } catch { /* この画面の間だけ使う */ }
  }
  function forgetSender() {
    try { localStorage.removeItem(SENDER_KEY); } catch { /* 残していなければ消すものもない */ }
  }
  // <input data-sender="zip|address|name|tel"> を差出人とつなぐ。直すたびに保存して onChange を呼ぶ
  function bindSender(root, onChange = () => {}) {
    const v = sender();
    root.querySelectorAll('[data-sender]').forEach((el) => {
      el.value = v[el.dataset.sender] || '';
      el.addEventListener('input', () => {
        v[el.dataset.sender] = el.value;
        saveSender(v);
        onChange(v);
      });
    });
    return v;
  }

  // data/ のファイルを手で直して書き間違えると、そのファイルが読み込めず画面が空になる。どこが悪いかを画面に出す
  const DATA = { PREFS: 'prefs.js', ASKS: 'asks-national.js または asks-local.js', TEMPLATE: 'template.js', MUNICIPALITIES: 'municipalities.js' };
  const broken = Object.keys(DATA).filter((k) => !window[k] || (k === 'ASKS' && !window.ASKS.length));
  if (broken.length && typeof document !== 'undefined' && !document.body?.dataset.skipDataCheck) {
    const p = document.createElement('p');
    p.className = 'data-error';
    p.textContent = `文面のデータを読み込めませんでした（data/${broken.map((k) => DATA[k]).join('、data/')}）。直したところに「,」や「'」の抜けがないか見直してください。`;
    document.body.prepend(p);
  }

  // 陳情の項目を category ごとにまとめ、見出しを付けた HTML にする（category が無ければ見出しなしで並べる）
  function askGroups(asks, render) {
    const groups = new Map();
    asks.forEach((a) => {
      const k = a.category || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    });
    return [...groups].map(([k, list]) => (k ? `<h4 class="ask-cat">${esc(k)}</h4>` : '') + list.map(render).join('')).join('');
  }

  // 項目の名前の横に付ける、だれに求めるかの小さな印
  // 出し先の向き：chinjo＝議会への陳情向け／yobo＝首長への要望書向け／both＝どちらでも。国への意見書は陳情向けだけ
  const ROUTE_LABEL = { chinjo: '陳情向け', yobo: '要望向け', both: '陳情でも要望でも' };
  const routeOf = (a) => (a.scope === 'local' ? (ROUTE_LABEL[a.route] ? a.route : 'both') : 'chinjo');
  const scopeTag = (a) => `<small class="ask-scope">${a.scope === 'local' ? '自治体の取り組み' : '国へ意見書'}</small><small class="ask-route ask-route-${routeOf(a)}">${ROUTE_LABEL[routeOf(a)]}</small>`;

  // 内容の札：研究の裏づけ（refs の secondary）・ほかの自治体の実施例（precedent）・費用が少ない（lowcost）
  const tagsOf = (a) => [
    (a.refs || []).some((r) => r.secondary) && ['research', '研究の裏づけあり'],
    a.precedent && ['precedent', `他自治体で実例あり（${a.precedent}）`],
    a.lowcost && ['lowcost', '低予算で実現可能'],
  ].filter(Boolean);
  // 運営がすでに出した項目の札（site/data/unei.js。読み込んでいないページでは付かない）
  const WEEK = '日月火水木金土';
  const dateJa = (ymd) => { const [y, m, d] = String(ymd).split('-').map(Number); const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return `${y}年${m}月${d}日（${WEEK[w]}）`; };
  const sentOf = (id) => ((typeof window !== 'undefined' && window.UNEI && window.UNEI.sent) || []).filter((r) => r.ask === id);
  const sentTag = (a) => sentOf(a.id).map((r) => `<small class="ask-tag ask-tag-sent">運営が${esc(r.to)}に提出済み（${esc(dateJa(r.date))}）</small>`).join('');
  const askTags = (a) => tagsOf(a).map(([k, t]) => `<small class="ask-tag ask-tag-${k}">${esc(t)}</small>`).join('') + sentTag(a);
  // 「調査中」の横から、ご意見のページを「種類・対象を自動で入れた」状態で開くリンク（利用者が種類を選ばなくてよい）
  // kind は feedback の種類（既定：根拠になる資料を知らせたい）。need='text' のときは URL でなく文章でもよい
  const askUrl = (target, ask, kind = 'missing_source', need = 'url', theme = '') => `/feedback?quick=1&kind=${kind}${theme ? `&theme=${theme}` : ''}&target=${encodeURIComponent(String(target).slice(0, 100))}&ask=${encodeURIComponent(String(ask).slice(0, 120))}${need === 'text' ? '&need=text' : ''}#fb-form`;
  // 調べきれていない所に、いまわかっている数を添える（site/data/progress.json。node scripts/intake/progress.js で作る）。読み込めるまでは空
  const progress = {};
  if (typeof fetch === 'function' && typeof document !== 'undefined') fetch('/data/progress.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) Object.assign(progress, d); }).catch(() => {});
  const known = (group, field) => {
    const x = ((progress.intake || {})[group] || {})[field];
    return x ? `（全国の市区町村${x.muni.of.toLocaleString('ja-JP')}のうち${x.muni.n.toLocaleString('ja-JP')}で確認済み・人口で${(100 * x.muni.pop / x.muni.total).toFixed(0)}%）` : '';
  };
  return { known, askUrl, jstToday, BLANK_TEXT, esc, sender, bindSender, forgetSender, remembers, setRemember, flash, copy, printTexts, reiwaToday, DATE_BLANK, askGroups, scopeTag, tagsOf, askTags, dateJa, sentOf, routeOf, ROUTE_LABEL };
})();
