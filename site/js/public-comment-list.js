// /public-comment：いま募集中のパブリックコメントの一覧。site/data/pubcom/open.json（案件の台帳 items.jsonl から scripts/intake/pubcom-db.js export が作る）を読む
// 絞り込み：区分・分野はチェックボックス（同じ項目の中は「どれか」、項目が違えば「すべてに」）。ことば（空白か読点で区切るとAND）・並び順は別。
// 地域は「あなたの地域に絞る」の1つの入力欄（郵便番号・自治体名）で選び、この端末のブラウザにだけ保存する。
// 条件は URL（?level=&field=&q=&sort=&mine=）に入れる
// 機関名を読みやすい位置で区切る（区切りは最大2か所。表示では半角スペースでつなぐ）。表示の「機関・対象」欄で使う。短い名前・空白を含む名前（部署名つきなど）は区切らない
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
// ローマ字で探す（ヘボン式・訓令式どちらでも）。かなの語と、市区町村・都道府県の読みを、ローマ字にそろえた文字列（語の切れ目は空白）にして比べる。
// yomi は site/js/yomi.js の Yomi
const PC_KANA_RUN = /[ぁ-ゖァ-ヺー]+/g;
const pcRomaHay = (text, yomi) => (String(text || '').match(PC_KANA_RUN) || [])
  .map((k) => yomi.normalize(yomi.kanaToRoma(yomi.toKata(k)))).join(' ');
const pcIsRoma = (t) => t.length >= 3 && /^[a-z'-]+$/.test(t);
const pcTokenHit = (hay, roma, t, yomi) => hay.includes(t) || (pcIsRoma(t) && !!roma && roma.includes(yomi.normalize(t)));
/* global module */
if (typeof module !== 'undefined' && module.exports) module.exports = { pcBreakOrg, pcRomaHay, pcIsRoma, pcTokenHit };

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
  // 締切の時刻が分かっている案件は、今日の締切でその時刻を過ぎたら「過ぎました」と出し、一覧の後ろへ回す（読み込んだ時点の時刻で判定）
  const nowHM = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(11, 16);
  const passed = (i) => !!i.time && i.deadline === today && /^\d{1,2}:\d{2}$/.test(i.time) && i.time.padStart(5, '0') < nowHM;
  const leftText = (d, over) => { const n = daysLeft(d); return over ? '時刻を過ぎました' : n <= 0 ? '今日まで' : `あと${n}日`; };
  const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');
  const LEVEL_ORDER = ['国', '都道府県', '市区町村', 'その他'];
  const NONE = '分類なし'; // 分野が1つも付いていない案件

  // ことばの探し方：全角半角・大文字小文字・「こども／子ども／子供」・「ヶ／ケ」の違いを無くす
  const normQ = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/子供|子ども|コドモ/g, 'こども').replace(/[ヶヵ]/g, 'ケ');
  const tokens = (q) => normQ(q).split(/[\s　,、，]+/).filter(Boolean);

  let romaOn = false; // ローマ字の読みの表（yomi.js・kana.js）を読み込み済みか
  let all = [];
  let who = {}; // 意見を出せる人（site/data/pubcom-eligibility.json。公式ページの記載を確かめた自治体だけ。org_id「都道府県/市区町村」が鍵）
  let meta = { checked: '', fields: [] };
  let levels = [];
  const sel = { level: new Set(), field: new Set(), q: '', mine: false, sort: 'deadline' };
  let place = null; // 自分の自治体（この端末に保存したもの）
  // 全件（900件を超える）を一度に描くとスマホで重いので、20件ずつ出す（「もっと見る」で足す。1件が約190pxあり、50件だと約1万pxになるので20件）
  const PAGE = 20;
  let limit = PAGE;

  // その案件に関係する都道府県（広域連合は、複数の都道府県にまたがることがある）
  const prefsOf = (i) => (i.prefs && i.prefs.length ? i.prefs : (i.pref ? [i.pref] : []));
  // 国と「その他」は、だれにも関係がある。都道府県は同じ県、市区町村は同じ市区町村（市区町村を選ばなければ、県内のすべて）
  const mineOf = (i) => i.level === '国' || i.level === 'その他'
    || (i.level === '都道府県' ? prefsOf(i).includes(place.pref) : MyPlace.same(place, i.pref, i.org.replace(i.pref, '')));

  // ---- 絞り込みの判定 ----
  const has = {
    level: (i, set) => set.has(i.level),
    field: (i, set) => (i.field.length ? i.field.some((f) => set.has(f)) : set.has(NONE)),
  };
  // skip の項目を除いた条件で絞る（各選択肢の件数を数えるため）
  const matches = (i, skip) => (skip === 'level' || !sel.level.size || has.level(i, sel.level))
    && (skip === 'field' || !sel.field.size || has.field(i, sel.field))
    && (!(sel.mine && place) || mineOf(i))
    && (!sel.q || tokens(sel.q).every((t) => (romaOn ? pcTokenHit(i.hay, i.roma, t, window.Yomi) : i.hay.includes(t))));

  // ---- URL ----
  const readUrl = () => {
    const p = new URLSearchParams(location.search);
    for (const k of ['level', 'field']) sel[k] = new Set((p.get(k) || '').split(',').filter(Boolean));
    sel.q = p.get('q') || '';
    sel.sort = ['deadline', 'new', 'org'].includes(p.get('sort')) ? p.get('sort') : 'deadline';
    sel.mine = !!place && p.get('mine') !== '0';
  };
  const writeUrl = () => {
    const p = new URLSearchParams();
    for (const k of ['level', 'field']) if (sel[k].size) p.set(k, [...sel[k]].join(','));
    if (sel.q) p.set('q', sel.q);
    if (sel.sort !== 'deadline') p.set('sort', sel.sort);
    if (place && !sel.mine) p.set('mine', '0');
    const s = p.toString();
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
  };

  // ---- 画面 ----
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // 機関名：区切り位置を半角スペースでつなぐ（強制改行はしない。入り切らないときだけスペースの位置で折り返す。検索・並べ替えは元の名前のまま）
  const orgNode = (org) => {
    const d = el('div', 'pc-org', pcBreakOrg(org).join(' '));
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

  // 公式ページに書かれていた「意見を出せる人」。確かめた自治体だけ「制限あり／どなたでも」を出す（確かめていないものは何も出さず、推し量らない）
  const WHO = { 住所: '住所のある人', 勤務: '在勤・通勤の人', 在学: '在学・通学の人', 事業所: '事務所・事業所のある個人や団体', 利害: 'その案件に利害関係のある人', 納税: '納税義務のある人' };
  const whoNode = (i) => {
    const w = i.level === '市区町村' ? who[i.org.replace(' ', '/')] : null;
    const known = w && isWebUrl(w.u) && (w.k === 'open' || (w.c || []).some((k) => WHO[k]));
    // 確かめていない自治体は「対象：未確認」と出し、元の案件ページの欄で確かめてもらう（推し量らない。国・その他は対象外）
    if (!known && (i.level === '市区町村' || i.level === '都道府県')) {
      const u = el('details', 'pc-who');
      u.appendChild(el('summary', 'pc-badge pc-badge-open', '対象：未確認'));
      u.appendChild(el('div', 'pc-tags hint-sm', 'この自治体は、意見を出せる人の範囲を、まだこのサイトで確かめていません。案件のページの「意見を出せる方」「対象」の欄で確かめてください（住んでいない人が出せるかは、案件によって違います）。'));
      return u;
    }
    if (!known) return null;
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
  };

  // いまの条件を、外せる印で並べる（画面の上に付いてくる）
  const activeChips = () => {
    const out = [];
    for (const g of ['level', 'field']) for (const v of sel[g]) out.push([g, v, v]);
    for (const t of tokens(sel.q)) out.push(['q', t, `ことば：${t}`]);
    if (sel.mine && place) out.push(['mine', '', `国・${place.pref}${place.muni || ''}・その他の案件だけ`]);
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
    $('pcWord').value = sel.q;
    $('pcSort').value = sel.sort;
    const chips = activeChips();
    const nIn = chips.filter(([g]) => g === 'level' || g === 'field').length;
    $('pcSummary').textContent = nIn ? `区分・分野・並び替え（${nIn}項目を選択中）` : '区分・分野・並び替え';
    const bar = $('pcActive');
    bar.textContent = '';
    bar.hidden = !chips.length;
    if (chips.length) {
      bar.appendChild(el('b', null, `いまの条件：${listLen}／${all.length}件`));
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

  const deadlineCell = (i) => {
    const box = el('div');
    // 年は今年と違うときだけ付ける（列を狭くして、案件名の欄を広く取る）
    const yr = i.deadline.slice(0, 4) === today.slice(0, 4) ? '' : `${i.deadline.slice(0, 4)}年`;
    const main = el('div', 'pc-dl');
    main.appendChild(el('span', 'pc-date', `${yr}${jpDay(i.deadline)}`));
    main.appendChild(el('span', 'pc-left', leftText(i.deadline, passed(i))));
    box.appendChild(main);
    const tags = el('div', `pc-tags hint-sm${i.time ? '' : ' pc-notime'}`, i.time ? `${i.time}まで${passed(i) ? '（過ぎました）' : ''}` : i.tchecked ? '時刻は不明（元のページに記載なし）' : '時刻は未確認（元のページで確認）');
    // スマホ用：時刻の右に機関名を出す（ふつうの画面では隠す。時刻があるカードだけ、下の機関名は隠してだぶらせない）
    if (i.time) {
      const sp = el('span', 'pc-org-sp', i.org); sp.title = i.org; tags.appendChild(sp);
      const w2 = whoNode(i); if (w2) tags.appendChild(w2); // 機関名の右に「対象」（スマホ用。ふつうの画面では機関の欄の方を出す）
    }
    box.appendChild(tags);
    return box;
  };
  // スマホでは、締切順のとき日付ごとにまとめる（見出し「12月25日（木）　あと5日」）。ふつうの画面では見出しを隠し、締切の列に日付を出す
  const dayHead = (d, over) => {
    const tr = document.createElement('tr');
    tr.className = over ? 'pc-day pc-day-over' : 'pc-day';
    const th = el('th', null, `${d.slice(0, 4) === today.slice(0, 4) ? '' : `${d.slice(0, 4)}年`}${jpDay(d)}　${leftText(d, over)}`);
    th.colSpan = 3;
    tr.appendChild(th);
    return tr;
  };

  const render = () => {
    const sorted = all.filter((i) => matches(i)).sort(sorters[sel.sort]);
    const list = [...sorted.filter((i) => !passed(i)), ...sorted.filter(passed)]; // 時刻を過ぎたものは、どの並び順でも最後
    rowsEl.textContent = '';
    const shown = list.slice(0, limit);
    rowsEl.classList.toggle('pc-grouped', sel.sort === 'deadline');
    let lastDay = '';
    for (const i of shown) {
      const over = passed(i);
      const dayKey = `${i.deadline}${over ? '!' : ''}`;
      if (sel.sort === 'deadline' && dayKey !== lastDay) { rowsEl.appendChild(dayHead(i.deadline, over)); lastDay = dayKey; }
      const tr = document.createElement('tr');
      tr.className = `${i.time ? 'pc-has-sp' : ''}${over ? ' pc-passed' : ''}`.trim();
      addCell(tr, '締切', deadlineCell(i)).className = 'pc-dl-cell';
      // 機関の欄には機関名（と、確かめた「対象」）だけを出す。区分・分野は上の条件欄で絞る
      const orgCell = el('div', 'pc-orgline');
      orgCell.append(orgNode(i.org));
      const wn = whoNode(i);
      if (wn) orgCell.appendChild(wn);
      addCell(tr, '機関・対象', orgCell);
      const a = el('a', 'pc-title', i.title);
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener';
      a.title = '元のページを新しいタブで開きます';
      addCell(tr, '案件', a);
      rowsEl.appendChild(tr);
    }
    $('pcTable').hidden = !list.length;
    if ($('pcStatic')) $('pcStatic').remove(); // JS なしの読み手向けの上位10件（HTML に書いてある）は、本物の一覧が出たら消す
    $('pcStatus').textContent = (all.length
      ? (list.length
        ? `${list.length}件${shown.length < list.length ? `のうち、${shown.length}件` : ''}を出しています（全${all.length}件。${{ deadline: '締切が近い順', new: '新しく載った順', org: '自治体順' }[sel.sort]}）`
        : `条件に合う案件がありません（全${all.length}件）。条件を減らしてみてください。`)
      : '募集中の案件を読み取れませんでした。しばらくしてからもう一度開くか、元のページ（e-Gov・各自治体）で探してください。') + (all.length && meta.checked ? `　一覧のデータ確認日：${jpDate(meta.checked)}` : '');
    renderPlaceNote();
    const rest = list.length - shown.length;
    $('pcMore').hidden = rest <= 0;
    $('pcMore').textContent = `もっと見る（残り${rest}件。${Math.min(PAGE, rest)}件ずつ）`;
    syncControls(list.length);
  };

  // ローマ字で探すときだけ、読みの表を読み込む（yomi.js と、市区町村の読みの kana.js）
  const loadScript = (src) => new Promise((resolve) => {
    const sc = document.createElement('script');
    sc.src = src; sc.onload = resolve; sc.onerror = resolve;
    document.head.appendChild(sc);
  });
  let romaLoading = null;
  const needRoma = (q) => !romaOn && tokens(q).some(pcIsRoma);
  const ensureRoma = () => {
    romaLoading ||= Promise.all([window.Yomi ? 0 : loadScript('/js/yomi.js'), window.KANA ? 0 : loadScript('/data/kana.js')]).then(() => {
      if (!window.Yomi) return;
      const K = window.KANA || {};
      for (const i of all) {
        const pk = K[i.pref] || {};
        const muni = i.level === '市区町村' ? i.org.replace(i.pref, '').trim() : '';
        const yomi = [...prefsOf(i).map((p) => (K[p] || {})['@']), muni && (pk[muni] || pk[MyPlace.norm(i.pref, muni)])].filter(Boolean).join(' ');
        i.roma = pcRomaHay(`${normQ(i.title)} ${yomi}`, window.Yomi);
      }
      romaOn = true;
    });
    return romaLoading;
  };

  // 選んだ市区町村の「意見募集のページ」を、このサイトが把握しているか。把握していなければ、0件でも「募集がない」とは限らない
  let unlisted = null; // site/data/pubcom/unlisted.json（意見募集のページが見つかっていない市区町村。「都道府県/市区町村」）
  const renderPlaceNote = () => {
    const box = $('pcPlaceNote');
    if (!box) return;
    if (!place || !place.muni || !unlisted) { box.hidden = true; return; }
    const miss = unlisted.some((k) => { const [p, m] = k.split('/'); return p === place.pref && MyPlace.same(place, p, m); });
    box.hidden = false;
    box.textContent = miss
      ? `${place.pref}${place.muni}：意見募集のページを、このサイトはまだ確認できていません（未確認）。件数が0でも、募集がないとは限りません。市区町村のホームページで「パブリックコメント」「意見募集」を探してください。`
      : `${place.pref}${place.muni}：意見募集のページを確認済みです。ただし、読み取れない案件もあるので、気になるときは市区町村のホームページでも確かめてください。`;
  };

  // 条件を変えたら、また先頭から
  const change = () => { limit = PAGE; writeUrl(); render(); };
  $('pcMore').addEventListener('click', () => { limit += PAGE; render(); });

  const load = async () => {
    try { const u = await fetch('/data/pubcom/unlisted.json'); if (u.ok) unlisted = (await u.json()).unlisted || []; } catch (e) { unlisted = null; }
    try { const w = await fetch('/data/pubcom-eligibility.json'); if (w.ok) who = await w.json(); } catch (e) { who = {}; }
    try {
      const r = await fetch('/data/pubcom/open.json');
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      meta = { checked: data.checked || '', fields: data.fields || [] };
      all = (data.items || []).filter((i) => i.deadline >= today && isWebUrl(i.url)).map((i) => ({
        ...i, field: i.field || [],
        hay: normQ(`${i.title} ${i.org} ${prefsOf(i).join(' ')} ${i.level} ${(i.field || []).join(' ')}`),
      }));
    } catch (e) {
      all = [];
    }
    levels = LEVEL_ORDER.filter((l) => l !== 'その他' || all.some((i) => i.level === 'その他'));
    buildChips();
    place = MyPlace.mountSearch($('pcPlace'), (pl) => { place = pl; sel.mine = !!pl; change(); });
    readUrl();
    if (needRoma(sel.q)) await ensureRoma();
    // 区分・分野は、条件を選んで開いたとき（URL に条件があるとき）だけ開いて始める。閉じておけば、最初の案件が1画面目に見える
    if (location.search && (sel.level.size || sel.field.size)) $('pcBox').open = true;
    render();
  };

  document.addEventListener('change', (e) => {
    const input = e.target.closest && e.target.closest('.pc-chip input');
    if (!input) return;
    const set = sel[input.dataset.group];
    if (input.checked) set.add(input.value); else set.delete(input.value);
    change();
  });
  $('pcSort').addEventListener('change', () => { sel.sort = $('pcSort').value; change(); });
  $('pcWord').addEventListener('input', async () => {
    sel.q = $('pcWord').value.trim();
    if (needRoma(sel.q)) await ensureRoma();
    if (sel.q === $('pcWord').value.trim()) change();
  });
  $('pcFilter').addEventListener('submit', (e) => e.preventDefault());
  $('pcReset').addEventListener('click', () => {
    sel.level.clear(); sel.field.clear(); sel.q = ''; sel.mine = false;
    change();
  });
  // 外せる印
  $('pcActive').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.pc-x');
    if (!b) return;
    const { g, v } = b.dataset;
    if (['level', 'field'].includes(g)) sel[g].delete(v);
    else if (g === 'q') sel.q = tokens(sel.q).filter((t) => t !== v).join(' ');
    else if (g === 'mine') sel.mine = false;
    change();
  });
  // 先頭へ戻る
  const top = $('pcTop');
  window.addEventListener('scroll', () => { top.hidden = window.scrollY < 800; }, { passive: true });
  top.addEventListener('click', () => { window.scrollTo({ top: 0 }); });
  load();
})();
