// /public-comment：いま募集中のパブリックコメントの一覧。site/data/pubcom/open.json（案件の台帳 items.jsonl から scripts/intake/pubcom-db.js export が作る）を読む
// 絞り込み：区分・分野・種類はチェックボックス（同じ項目の中は「どれか」、項目が違えば「すべてに」）。都道府県・ことば（空白か読点で区切るとAND）・並び順は別。
// 条件は URL（?level=&field=&type=&pref=&q=&sort=&mine=&other=）に入れる
// 機関名を読みやすい位置で区切る（改行は最大2回）。表示の「機関・対象」欄で使う。短い名前・空白を含む名前（部署名つきなど）は区切らない
const PC_PREFS = /^(北海道|(?:東京|京都|大阪)[都府]|.{2,3}県)/;
const PC_WORDS = ['広域連合', '推進機構', '総合機構', '医療機構', '振興機構', '支援機構', '研究機構', '年金基金', '事業団'];
const pcBreakOrg = (org) => {
  const s = String(org || '');
  if (s.length <= 6) return [s];
  const cuts = new Set();
  let rest = s;
  const m = PC_PREFS.exec(s);
  if (m && s.length > 8 && s.length > m[0].length + 1) { // 都道府県名のあとで区切る（「鹿児島県 鹿児島市」の空白も区切りにする）
    cuts.add(m[0].length);
    if (s[m[0].length] === ' ') rest = s.slice(m[0].length + 1);
  }
  if (/\s/.test(rest.trim())) return cuts.size ? [m[0], rest.trim()] : [s];
  const base = s.length - rest.length;
  for (const w of PC_WORDS) {
    const k = rest.indexOf(w, 2);
    if (k > 0) cuts.add(base + k);
  }
  const pts = [...cuts].sort((a, b) => a - b).slice(0, 2);
  const out = [];
  let from = 0;
  for (const c of pts) { const part = s.slice(from, c).trim(); if (part) out.push(part); from = c; }
  out.push(s.slice(from).trim());
  return out.filter(Boolean);
};
if (typeof module !== 'undefined' && module.exports) module.exports = { pcBreakOrg };

(() => {
  if (typeof document === 'undefined') return;
  const $ = (id) => document.getElementById(id);
  const rowsEl = $('pcRows');
  if (!rowsEl) return;

  // 日本時間の今日（YYYY-MM-DD）。ファイルを作ったあとに締切が過ぎたものは、ここで外す
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const isWebUrl = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || ''));
  const WEEK = '日月火水木金土';
  const wday = (d) => WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()];
  const jpDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : ''; };
  const jpDay = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${+m[2]}月${+m[3]}日（${wday(d)}）` : ''; };
  const daysLeft = (d) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const leftText = (d) => { const n = daysLeft(d); return n <= 0 ? '今日まで' : `あと${n}日`; };
  const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');
  const LEVEL_ORDER = ['国', '都道府県', '市区町村', 'その他'];
  const NONE = '分類なし'; // 分野が1つも付いていない案件

  // ことばの探し方：全角半角・大文字小文字・「こども／子ども／子供」・「ヶ／ケ」の違いを無くす
  const normQ = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/子供|子ども|コドモ/g, 'こども').replace(/[ヶヵ]/g, 'ケ');
  const tokens = (q) => normQ(q).split(/[\s　,、，]+/).filter(Boolean);

  let all = [];
  let who = {}; // 意見を出せる人（site/data/pubcom-eligibility.json。公式ページの記載を確かめた自治体だけ。org_id「都道府県/市区町村」が鍵）
  let meta = { checked: '', fields: [], types: [] };
  let levels = [];
  const sel = { level: new Set(), field: new Set(), type: new Set(), pref: '', q: '', mine: false, other: false, sort: 'deadline' };
  let place = null; // 自分の自治体（この端末に保存したもの）
  // 全件（900件を超える）を一度に描くとスマホで重いので、50件ずつ出す（「もっと見る」で足す）
  const PAGE = 50;
  let limit = PAGE;

  // その案件に関係する都道府県（広域連合は、複数の都道府県にまたがることがある）
  const prefsOf = (i) => (i.prefs && i.prefs.length ? i.prefs : (i.pref ? [i.pref] : []));
  // 国は、だれにも関係がある。都道府県は同じ県、市区町村は同じ市区町村（市区町村を選ばなければ、県内のすべて）。「その他」は、任意のチェックを入れたときだけ
  const mineOf = (i) => i.level === '国' || (i.level === 'その他' ? sel.other
    : (i.level === '都道府県' ? prefsOf(i).includes(place.pref) : MyPlace.same(place, i.pref, i.org.replace(i.pref, ''))));

  // ---- 絞り込みの判定 ----
  const has = {
    level: (i, set) => set.has(i.level),
    field: (i, set) => (i.field.length ? i.field.some((f) => set.has(f)) : set.has(NONE)),
    type: (i, set) => set.has(i.type),
  };
  // skip の項目を除いた条件で絞る（各選択肢の件数を数えるため）。skip が 'pref' のときは、都道府県の条件を除く
  const matches = (i, skip) => (skip === 'level' || !sel.level.size || has.level(i, sel.level))
    && (skip === 'field' || !sel.field.size || has.field(i, sel.field))
    && (skip === 'type' || !sel.type.size || has.type(i, sel.type))
    && (!(sel.mine && place) || mineOf(i))
    && (skip === 'pref' || !sel.pref || prefsOf(i).includes(sel.pref))
    && (!sel.q || tokens(sel.q).every((t) => i.hay.includes(t)));

  // ---- URL ----
  const readUrl = () => {
    const p = new URLSearchParams(location.search);
    for (const k of ['level', 'field', 'type']) sel[k] = new Set((p.get(k) || '').split(',').filter(Boolean));
    sel.pref = p.get('pref') || '';
    sel.q = p.get('q') || '';
    sel.sort = ['deadline', 'new', 'org'].includes(p.get('sort')) ? p.get('sort') : 'deadline';
    sel.other = p.get('other') === '1';
    sel.mine = !!place && p.get('mine') !== '0';
  };
  const writeUrl = () => {
    const p = new URLSearchParams();
    for (const k of ['level', 'field', 'type']) if (sel[k].size) p.set(k, [...sel[k]].join(','));
    if (sel.pref) p.set('pref', sel.pref);
    if (sel.q) p.set('q', sel.q);
    if (sel.sort !== 'deadline') p.set('sort', sel.sort);
    if (sel.other) p.set('other', '1');
    if (place && !sel.mine) p.set('mine', '0');
    const s = p.toString();
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
  };

  // ---- 画面 ----
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // 機関名：区切り位置に <br> を入れる（検索・並べ替えは元の名前のまま）
  const orgNode = (org) => {
    const d = el('div', 'pc-org');
    pcBreakOrg(org).forEach((part, n) => { if (n) d.appendChild(document.createElement('br')); d.append(part); });
    d.title = org;
    return d;
  };
  const addCell = (tr, label, node) => {
    const td = document.createElement('td');
    td.dataset.label = label;
    td.appendChild(node);
    tr.appendChild(td);
    return td;
  };

  // 公式ページに書かれていた「意見を出せる人」。確かめた自治体だけ「制限あり／どなたでも」、確かめていないものは「未確認」（推し量らない）
  const WHO = { 住所: '住所のある人', 勤務: '在勤・通勤の人', 在学: '在学・通学の人', 事業所: '事務所・事業所のある個人や団体', 利害: 'その案件に利害関係のある人', 納税: '納税義務のある人' };
  const whoNode = (i) => {
    const w = i.level === '市区町村' ? who[i.org.replace(' ', '/')] : null;
    const known = w && isWebUrl(w.u) && (w.k === 'open' || (w.c || []).some((k) => WHO[k]));
    if (!known) {
      const b = el('span', 'pc-badge pc-badge-unknown', '対象：未確認');
      b.title = 'この機関が、住民以外の意見を受け付けるかは、まだ確かめていません。元のページで確かめてください。';
      return b;
    }
    const open = w.k === 'open';
    const det = el('details', 'pc-who');
    det.appendChild(el('summary', `pc-badge ${open ? 'pc-badge-open' : 'pc-badge-limit'}`, open ? '対象：どなたでも' : '対象：制限あり'));
    const note = el('div', 'pc-tags hint-sm');
    const a = el('a', null, '公式ページ');
    a.href = w.u; a.target = '_blank'; a.rel = 'noopener';
    note.append(a, `（${jpDate(w.d)}に確認）では、意見を出せる人は`,
      open ? 'どなたでも。' : `${(w.c || []).map((k) => WHO[k]).filter(Boolean).join('、')}に限る。`,
      '案件によって違うことがあります。');
    det.appendChild(note);
    return det;
  };

  const chip = (group, value, label) => {
    const l = el('label', 'pc-chip');
    const input = document.createElement('input');
    input.type = 'checkbox'; input.value = value; input.dataset.group = group;
    const n = el('small', 'pc-n');
    l.append(input, el('span', null, label || value), n);
    return l;
  };

  const buildChips = () => {
    const add = (box, group, values) => { for (const v of values) $(box).appendChild(chip(group, v)); };
    add('pcLevels', 'level', levels);
    add('pcFields', 'field', [...meta.fields, NONE]);
    add('pcTypes', 'type', meta.types);
    for (const p of PREFS) { // 0件の県（鳥取県など）も出す
      const o = document.createElement('option'); o.value = p; o.textContent = p; $('pcPref').appendChild(o);
    }
  };

  // いまの条件を、外せる印で並べる（画面の上に付いてくる）
  const activeChips = () => {
    const out = [];
    for (const g of ['level', 'field', 'type']) for (const v of sel[g]) out.push([g, v, v]);
    if (sel.pref) out.push(['pref', sel.pref, `${sel.pref}の案件だけ`]);
    for (const t of tokens(sel.q)) out.push(['q', t, `ことば：${t}`]);
    if (sel.mine && place) out.push(['mine', '', `国と${place.pref}${place.muni || ''}の案件だけ`]);
    if (sel.other && sel.mine && place) out.push(['other', '', '「その他」も含む']);
    return out;
  };

  const syncControls = (listLen) => {
    document.querySelectorAll('.pc-chip input').forEach((input) => {
      const g = input.dataset.group;
      input.checked = sel[g].has(input.value);
      // 件数：その項目を除いた条件で絞り、この選択肢に当てはまる案件の数
      const n = all.filter((i) => matches(i, g) && has[g](i, new Set([input.value]))).length;
      input.parentElement.querySelector('.pc-n').textContent = `（${n}）`;
      input.parentElement.classList.toggle('pc-zero', n === 0 && !input.checked);
    });
    // 都道府県の件数（0件の県も選べる）
    const byPref = {};
    for (const i of all) if (matches(i, 'pref')) for (const p of prefsOf(i)) byPref[p] = (byPref[p] || 0) + 1;
    [...$('pcPref').options].forEach((o) => { if (o.value) o.textContent = `${o.value}（${byPref[o.value] || 0}件）`; });
    $('pcPref').value = sel.pref;
    $('pcWord').value = sel.q;
    $('pcSort').value = sel.sort;
    $('pcMine').checked = sel.mine && !!place;
    $('pcMine').disabled = !place;
    $('pcOther').checked = sel.other;
    $('pcOther').disabled = !(sel.mine && place);
    const chips = activeChips();
    $('pcSummary').textContent = chips.length ? `絞り込み・並び替え（${chips.length}項目を選択中）` : '絞り込み・並び替え';
    const bar = $('pcActive');
    bar.textContent = '';
    bar.hidden = !chips.length;
    if (chips.length) {
      bar.appendChild(el('b', null, `いまの条件：${listLen}件`));
      for (const [g, v, label] of chips) {
        const b = el('button', 'pc-x', `${label} ×`);
        b.type = 'button'; b.dataset.g = g; b.dataset.v = v;
        b.setAttribute('aria-label', `条件「${label}」を外す`);
        bar.appendChild(b);
      }
    }
    // 表の見出しは、固定の条件欄の下に付ける
    document.documentElement.style.setProperty('--pc-bar', bar.hidden ? '0px' : `${bar.offsetHeight}px`);
  };

  // 並び順
  const levelRank = (i) => LEVEL_ORDER.indexOf(i.level);
  const sorters = {
    deadline: (a, b) => a.deadline.localeCompare(b.deadline) || levelRank(a) - levelRank(b) || a.org.localeCompare(b.org, 'ja'),
    new: (a, b) => (b.seen || '').localeCompare(a.seen || '') || a.deadline.localeCompare(b.deadline),
    org: (a, b) => levelRank(a) - levelRank(b) || PREFS.indexOf(a.pref) - PREFS.indexOf(b.pref) || a.org.localeCompare(b.org, 'ja') || a.deadline.localeCompare(b.deadline),
  };
  const groupKey = {
    deadline: (i) => i.deadline,
    new: (i) => i.seen || '',
    org: (i) => i.org,
  };
  const groupText = {
    deadline: (k) => `${jpDay(k)}　${leftText(k)}`,
    new: (k) => (k ? `${jpDay(k)}に載った` : '載った日が不明'),
    org: (k) => k,
  };

  const deadlineCell = (i) => {
    const box = el('div');
    // 年は今年と違うときだけ付ける（列を狭くして、案件名の欄を広く取る）
    const yr = i.deadline.slice(0, 4) === today.slice(0, 4) ? '' : `${i.deadline.slice(0, 4)}年`;
    box.appendChild(el('div', 'pc-date', `${yr}${jpDay(i.deadline)}`));
    box.appendChild(el('div', 'pc-left', leftText(i.deadline)));
    box.appendChild(el('div', 'pc-tags hint-sm', i.time ? `${i.time}まで` : '時刻は元のページで確認'));
    return box;
  };

  let shownList = [];
  const render = () => {
    const list = all.filter((i) => matches(i)).sort(sorters[sel.sort]);
    shownList = list;
    rowsEl.textContent = '';
    const shown = list.slice(0, limit);
    let prev = null;
    for (const i of shown) {
      const k = groupKey[sel.sort](i);
      if (k !== prev) {
        const h = document.createElement('tr');
        h.className = 'pc-day';
        if (sel.sort === 'deadline') h.dataset.day = k;
        const th = el('th', null, groupText[sel.sort](k));
        th.colSpan = 3; th.scope = 'colgroup';
        h.appendChild(th);
        rowsEl.appendChild(h);
        prev = k;
      }
      const tr = document.createElement('tr');
      addCell(tr, '締切', deadlineCell(i));
      // 区分・分野・種類は、案件名の欄ではなく、機関の欄に控えめに出す（絞り込みは上の条件欄で行う）
      const orgCell = el('div');
      orgCell.append(orgNode(i.org), whoNode(i),
        el('div', 'pc-tags hint-sm', `${i.level}／${i.field.length ? i.field.join('・') : NONE}／${i.type}`));
      addCell(tr, '機関・対象', orgCell);
      const a = el('a', 'pc-title', i.title);
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener';
      a.title = '元のページを新しいタブで開きます';
      addCell(tr, '案件', a);
      rowsEl.appendChild(tr);
    }
    $('pcTable').hidden = !list.length;
    $('pcStatus').textContent = all.length
      ? (list.length
        ? `${list.length}件${shown.length < list.length ? `のうち、${shown.length}件` : ''}を出しています（全${all.length}件。${{ deadline: '締切が近い順', new: '新しく載った順', org: '自治体順' }[sel.sort]}）`
        : `条件に合う案件がありません（全${all.length}件）。条件を減らしてみてください。`)
      : '募集中の案件を読み取れませんでした。しばらくしてからもう一度開くか、元のページ（e-Gov・各自治体）で探してください。';
    const rest = list.length - shown.length;
    $('pcMore').hidden = rest <= 0;
    $('pcMore').textContent = `もっと見る（残り${rest}件。${Math.min(PAGE, rest)}件ずつ）`;
    // 締切日へ移動（締切順のときだけ）
    const days = {};
    for (const i of list) days[i.deadline] = (days[i.deadline] || 0) + 1;
    const jump = $('pcJump');
    jump.textContent = '';
    jump.appendChild(new Option('日付を選ぶ', ''));
    for (const [d, n] of Object.entries(days)) jump.appendChild(new Option(`${jpDay(d)}（${n}件）`, d));
    $('pcJumpLabel').hidden = sel.sort !== 'deadline' || !list.length;
    syncControls(list.length);
  };

  const overview = () => {
    const n = all.length;
    const t = all.filter((i) => i.deadline === today).length;
    $('pcOverview').textContent = n
      ? `いま募集中：全${n}件（今日が締切：${t}件）｜データ更新日：${jpDate(meta.checked)}｜国は毎日、自治体は週1回の更新です。載っていない自治体・機関があります（詳しくは下の「見るときの注意」）。`
      : '募集中の案件を読み取れませんでした。';
  };

  // 条件を変えたら、また先頭から
  const change = () => { limit = PAGE; writeUrl(); render(); };
  $('pcMore').addEventListener('click', () => { limit += PAGE; render(); });

  const load = async () => {
    try { const w = await fetch('/data/pubcom-eligibility.json'); if (w.ok) who = await w.json(); } catch (e) { who = {}; }
    try {
      const r = await fetch('/data/pubcom/open.json');
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      meta = { checked: data.checked || '', fields: data.fields || [], types: data.types || [] };
      all = (data.items || []).filter((i) => i.deadline >= today && isWebUrl(i.url)).map((i) => ({
        ...i, field: i.field || [], type: i.type || 'その他',
        hay: normQ(`${i.title} ${i.org} ${prefsOf(i).join(' ')} ${i.level} ${(i.field || []).join(' ')} ${i.type || ''}`),
      }));
    } catch (e) {
      all = [];
    }
    levels = LEVEL_ORDER.filter((l) => l !== 'その他' || all.some((i) => i.level === 'その他'));
    buildChips();
    place = MyPlace.mount($('pcPlace'), (pl) => { place = pl; sel.mine = !!pl; change(); });
    readUrl();
    // スマホでは、条件を選んでいなければ、絞り込みを閉じて始める
    if (window.matchMedia('(max-width: 640px)').matches && !location.search) $('pcBox').open = false;
    overview();
    render();
  };

  document.addEventListener('change', (e) => {
    const input = e.target.closest && e.target.closest('.pc-chip input');
    if (!input) return;
    const set = sel[input.dataset.group];
    if (input.checked) set.add(input.value); else set.delete(input.value);
    change();
  });
  $('pcMine').addEventListener('change', () => { sel.mine = $('pcMine').checked; change(); });
  $('pcOther').addEventListener('change', () => { sel.other = $('pcOther').checked; change(); });
  $('pcPref').addEventListener('change', () => { sel.pref = $('pcPref').value; change(); });
  $('pcSort').addEventListener('change', () => { sel.sort = $('pcSort').value; change(); });
  $('pcWord').addEventListener('input', () => { sel.q = $('pcWord').value.trim(); change(); });
  $('pcFilter').addEventListener('submit', (e) => e.preventDefault());
  $('pcReset').addEventListener('click', () => {
    sel.level.clear(); sel.field.clear(); sel.type.clear(); sel.pref = ''; sel.q = ''; sel.mine = false; sel.other = false;
    change();
  });
  // 外せる印
  $('pcActive').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.pc-x');
    if (!b) return;
    const { g, v } = b.dataset;
    if (['level', 'field', 'type'].includes(g)) sel[g].delete(v);
    else if (g === 'pref') sel.pref = '';
    else if (g === 'q') sel.q = tokens(sel.q).filter((t) => t !== v).join(' ');
    else if (g === 'mine') { sel.mine = false; sel.other = false; }
    else if (g === 'other') sel.other = false;
    change();
  });
  // 締切日へ移動：まだ描いていない日なら、そこまで描いてから動く
  $('pcJump').addEventListener('change', () => {
    const d = $('pcJump').value;
    if (!d) return;
    const idx = shownList.findIndex((i) => i.deadline === d);
    if (idx >= limit) { limit = idx + PAGE; render(); }
    const row = rowsEl.querySelector(`tr[data-day="${d}"]`);
    if (row) row.scrollIntoView({ behavior: 'auto', block: 'start' });
    $('pcJump').value = '';
  });
  // 先頭へ戻る
  const top = $('pcTop');
  window.addEventListener('scroll', () => { top.hidden = window.scrollY < 800; }, { passive: true });
  top.addEventListener('click', () => { window.scrollTo({ top: 0 }); });
  load();
})();
