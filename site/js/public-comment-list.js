// /public-comment：いま募集中のパブリックコメントの一覧。site/data/pubcom/open.json（案件の台帳 items.jsonl から scripts/intake/pubcom-db.js export が作る）を読む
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

  let all = [];
  let checked = '';

  const addCell = (tr, text, node) => {
    const td = document.createElement('td');
    if (node) td.appendChild(node); else td.textContent = text;
    tr.appendChild(td);
  };

  const render = () => {
    const level = $('pcLevel').value;
    const pref = $('pcPref').value;
    const word = $('pcWord').value.trim();
    const list = all.filter((i) => (!level || i.level === level)
      && (!pref || i.pref === pref)
      && (!word || i.title.includes(word) || i.org.includes(word)));
    rowsEl.textContent = '';
    for (const i of list) {
      const tr = document.createElement('tr');
      const n = daysLeft(i.deadline);
      addCell(tr, `${jpDate(i.deadline)}（${n <= 0 ? '今日まで' : `あと${n}日`}）`);
      addCell(tr, i.level);
      addCell(tr, i.org);
      const a = document.createElement('a');
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = i.title;
      addCell(tr, '', a);
      rowsEl.appendChild(tr);
    }
    $('pcTable').hidden = !list.length;
    $('pcStatus').textContent = all.length
      ? `${list.length}件を出しています（全${all.length}件。締切が近い順。データの更新：${jpDate(checked)}）`
      : '募集中の案件を読み取れませんでした。しばらくしてからもう一度開くか、元のページ（e-Gov・各自治体）で探してください。';
  };

  const load = async () => {
    try {
      const r = await fetch('/data/pubcom/open.json');
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      checked = data.checked || '';
      all = (data.items || []).filter((i) => i.deadline >= today && isWebUrl(i.url));
    } catch (e) {
      all = [];
    }
    const sel = $('pcPref');
    for (const p of PREFS.filter((x) => all.some((i) => i.pref === x))) {
      const o = document.createElement('option'); o.value = p; o.textContent = p; sel.appendChild(o);
    }
    // 「その他」の案件が入ったら、区分に出す
    if (all.some((i) => i.level === 'その他')) {
      const o = document.createElement('option'); o.value = 'その他'; o.textContent = 'その他'; $('pcLevel').appendChild(o);
    }
    render();
  };

  ['pcLevel', 'pcPref', 'pcWord'].forEach((id) => $(id).addEventListener('input', render));
  $('pcFilter').addEventListener('submit', (e) => e.preventDefault());
  load();
})();
