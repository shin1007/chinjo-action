// /public-comment：いま募集中のパブリックコメントの一覧。site/data/pubcom/open.json（案件の台帳 items.jsonl から scripts/intake/pubcom-db.js export が作る）を読む
// 絞り込み：区分・分野・種類はチェックボックス（同じ項目の中は「どれか」、項目が違えば「すべてに」）。都道府県とことばは別。条件は URL（?level=&field=&type=&pref=&q=）に入れる
(() => {
  const $ = (id) => document.getElementById(id);
  const rowsEl = $('pcRows');
  if (!rowsEl) return;

  // 日本時間の今日（YYYY-MM-DD）。ファイルを作ったあとに締切が過ぎたものは、ここで外す
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const isWebUrl = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || ''));
  const jpDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : ''; };
  const daysLeft = (d) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');
  const NONE = '分類なし'; // 分野が1つも付いていない案件

  let all = [];
  let who = {}; // 意見を出せる人（site/data/pubcom-eligibility.json。公式ページの記載を確かめた自治体だけ。org_id「都道府県/市区町村」が鍵）
  let meta = { checked: '', fields: [], types: [] };
  let levels = [];
  const sel = { level: new Set(), field: new Set(), type: new Set(), pref: '', q: '', mine: false };
  let place = null; // 自分の自治体（この端末に保存したもの）
  // 全件（700件を超える）を一度に描くとスマホで重いので、締切が近い順に50件ずつ出す（「もっと見る」で足す）
  const PAGE = 50;
  let limit = PAGE;

  // 国と「その他」は、だれにも関係がある。都道府県は同じ県、市区町村は同じ市区町村（市区町村を選ばなければ、県内のすべて）
  const mineOf = (i) => i.level === '国' || i.level === 'その他'
    || (i.level === '都道府県' ? i.pref === place.pref : MyPlace.same(place, i.pref, i.org.replace(i.pref, '')));

  // ---- 絞り込みの判定 ----
  const has = {
    level: (i, set) => set.has(i.level),
    field: (i, set) => (i.field.length ? i.field.some((f) => set.has(f)) : set.has(NONE)),
    type: (i, set) => set.has(i.type),
  };
  // skip の項目を除いた条件で絞る（各選択肢の件数を数えるため）
  const matches = (i, skip) => (skip === 'level' || !sel.level.size || has.level(i, sel.level))
    && (skip === 'field' || !sel.field.size || has.field(i, sel.field))
    && (skip === 'type' || !sel.type.size || has.type(i, sel.type))
    && (!(sel.mine && place) || mineOf(i))
    && (!sel.pref || i.pref === sel.pref)
    && (!sel.q || i.title.includes(sel.q) || i.org.includes(sel.q));

  // ---- URL ----
  const readUrl = () => {
    const p = new URLSearchParams(location.search);
    for (const k of ['level', 'field', 'type']) sel[k] = new Set((p.get(k) || '').split(',').filter(Boolean));
    sel.pref = p.get('pref') || '';
    sel.q = p.get('q') || '';
    sel.mine = !!place && p.get('mine') !== '0';
  };
  const writeUrl = () => {
    const p = new URLSearchParams();
    for (const k of ['level', 'field', 'type']) if (sel[k].size) p.set(k, [...sel[k]].join(','));
    if (sel.pref) p.set('pref', sel.pref);
    if (sel.q) p.set('q', sel.q);
    if (place && !sel.mine) p.set('mine', '0');
    const s = p.toString();
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
  };

  // ---- 画面 ----
  const addCell = (tr, text, node) => {
    const td = document.createElement('td');
    if (node) td.appendChild(node); else td.textContent = text;
    tr.appendChild(td);
    return td;
  };

  // 公式ページに書かれていた「意見を出せる人」。確かめていない自治体には何も出さない（推し量らない）
  const WHO = { 住所: '住所のある人', 勤務: '在勤・通勤の人', 在学: '在学・通学の人', 事業所: '事務所・事業所のある個人や団体', 利害: 'その案件に利害関係のある人', 納税: '納税義務のある人' };
  const whoNode = (i) => {
    const w = i.level === '市区町村' ? who[i.org.replace(' ', '/')] : null;
    if (!w || !isWebUrl(w.u) || (w.k !== 'open' && !(w.c || []).some((k) => WHO[k]))) return null;
    const box = document.createElement('div');
    box.className = 'pc-tags hint-sm';
    const a = document.createElement('a');
    a.href = w.u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '公式ページ';
    box.append(a, `（${jpDate(w.d)}に確認）では、意見を出せる人は`,
      w.k === 'open' ? 'どなたでも。' : `${(w.c || []).map((k) => WHO[k]).filter(Boolean).join('、')}に限る。`,
      '案件によって違うことがあります。');
    return box;
  };

  const chip = (group, value, label) => {
    const l = document.createElement('label');
    l.className = 'pc-chip';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.value = value; input.dataset.group = group;
    const name = document.createElement('span'); name.textContent = label || value;
    const n = document.createElement('small'); n.className = 'pc-n';
    l.append(input, name, n);
    return l;
  };

  const buildChips = () => {
    const add = (box, group, values) => { for (const v of values) $(box).appendChild(chip(group, v)); };
    add('pcLevels', 'level', levels);
    add('pcFields', 'field', [...meta.fields, NONE]);
    add('pcTypes', 'type', meta.types);
    for (const p of PREFS.filter((x) => all.some((i) => i.pref === x))) {
      const o = document.createElement('option'); o.value = p; o.textContent = p; $('pcPref').appendChild(o);
    }
  };

  const syncControls = () => {
    document.querySelectorAll('.pc-chip input').forEach((input) => {
      const g = input.dataset.group;
      input.checked = sel[g].has(input.value);
      // 件数：その項目を除いた条件で絞り、この選択肢に当てはまる案件の数
      const n = all.filter((i) => matches(i, g) && has[g](i, new Set([input.value]))).length;
      input.parentElement.querySelector('.pc-n').textContent = `（${n}）`;
      input.parentElement.classList.toggle('pc-zero', n === 0 && !input.checked);
    });
    $('pcPref').value = sel.pref;
    $('pcWord').value = sel.q;
    const count = sel.level.size + sel.field.size + sel.type.size + (sel.pref ? 1 : 0) + (sel.q ? 1 : 0);
    $('pcMine').checked = sel.mine && !!place;
    $('pcMine').disabled = !place;
    $('pcSummary').textContent = count ? `絞り込み（${count}項目を選択中）` : '絞り込み';
  };

  const render = () => {
    const list = all.filter((i) => matches(i));
    rowsEl.textContent = '';
    const shown = list.slice(0, limit);
    for (const i of shown) {
      const tr = document.createElement('tr');
      const n = daysLeft(i.deadline);
      addCell(tr, `${jpDate(i.deadline)}（${n <= 0 ? '今日まで' : `あと${n}日`}）`);
      addCell(tr, i.level);
      const orgCell = document.createElement('div');
      orgCell.append(i.org);
      const wn = whoNode(i);
      if (wn) orgCell.appendChild(wn);
      addCell(tr, '', orgCell);
      const cell = document.createElement('div');
      const a = document.createElement('a');
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = i.title;
      const tags = document.createElement('div');
      tags.className = 'pc-tags hint-sm';
      tags.textContent = `${i.field.length ? i.field.join('・') : NONE}／${i.type}`;
      cell.append(a, tags);
      const fb = document.createElement('div');
      fb.className = 'pc-tags hint-sm';
      const fl = document.createElement('a');
      fl.href = `/feedback?kind=fact_error&target=${encodeURIComponent(`パブコメの分類：${i.title}`.slice(0, 100))}`;
      fl.textContent = '分類が違う？';
      fb.append('自動で付けた分類です。', fl);
      cell.appendChild(fb);
      addCell(tr, '', cell);
      rowsEl.appendChild(tr);
    }
    $('pcTable').hidden = !list.length;
    $('pcStatus').textContent = all.length
      ? (list.length
        ? `${list.length}件${shown.length < list.length ? `のうち、締切が近い${shown.length}件` : ''}を出しています（全${all.length}件。締切が近い順。データの更新：${jpDate(meta.checked)}）`
        : `条件に合う案件がありません（全${all.length}件）。条件を減らしてみてください。`)
      : '募集中の案件を読み取れませんでした。しばらくしてからもう一度開くか、元のページ（e-Gov・各自治体）で探してください。';
    const rest = list.length - shown.length;
    $('pcMore').hidden = rest <= 0;
    $('pcMore').textContent = `もっと見る（残り${rest}件。${Math.min(PAGE, rest)}件ずつ）`;
    syncControls();
  };

  // 条件を変えたら、また締切が近い50件から
  const change = () => { limit = PAGE; writeUrl(); render(); };
  $('pcMore').addEventListener('click', () => { limit += PAGE; render(); });

  const load = async () => {
    try { const w = await fetch('/data/pubcom-eligibility.json'); if (w.ok) who = await w.json(); } catch (e) { who = {}; }
    try {
      const r = await fetch('/data/pubcom/open.json');
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      meta = { checked: data.checked || '', fields: data.fields || [], types: data.types || [] };
      all = (data.items || []).filter((i) => i.deadline >= today && isWebUrl(i.url)).map((i) => ({ ...i, field: i.field || [], type: i.type || 'その他' }));
    } catch (e) {
      all = [];
    }
    levels = ['国', '都道府県', '市区町村', ...(all.some((i) => i.level === 'その他') ? ['その他'] : [])];
    buildChips();
    place = MyPlace.mount($('pcPlace'), (pl) => { place = pl; sel.mine = !!pl; change(); });
    readUrl();
    // スマホでは、条件を選んでいなければ、絞り込みを閉じて始める
    if (window.matchMedia('(max-width: 640px)').matches && !location.search) $('pcBox').open = false;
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
  $('pcPref').addEventListener('change', () => { sel.pref = $('pcPref').value; change(); });
  $('pcWord').addEventListener('input', () => { sel.q = $('pcWord').value.trim(); change(); });
  $('pcFilter').addEventListener('submit', (e) => e.preventDefault());
  $('pcReset').addEventListener('click', () => {
    sel.level.clear(); sel.field.clear(); sel.type.clear(); sel.pref = ''; sel.q = ''; sel.mine = false;
    change();
  });
  load();
})();
