// /public-comment：いま募集中のパブリックコメントの一覧（国：/api/public-comments?all=1、自治体：/data/state/pubcom-open.json）
(() => {
  const $ = (id) => document.getElementById(id);
  const rowsEl = $('pcRows');
  if (!rowsEl) return;

  // 日本時間の今日（YYYY-MM-DD）
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const isWebUrl = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || ''));
  const jpDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : ''; };
  const daysLeft = (d) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);

  // 自治体ID（「三重県/熊野市」「北海道/@」）から、区分・都道府県・機関名を作る
  const local = (id) => {
    const [pref, name] = String(id).split('/');
    return name === '@' ? { level: '都道府県', pref, org: pref } : { level: '市区町村', pref, org: `${pref} ${name}` };
  };

  // 案件の題名ではなく、一覧・説明のページの題名（「パブリックコメント一覧」「現在意見募集中の案件」など）は載せない
  const GENERIC = /一覧|実施状況|パブリック・?コメントの状況|今年度の状況|現在.*(?:案件|パブリック)|募集中の案件|募集中のもの|募集中の計画|募集予定|今後実施|実施中の案件|募集終了案件|パブリック・?コメント案件$|意見募集中$|^パブリック・?コメント(?:の募集|について)?$|^パブリック・?コメント（|^市民コメントの募集$/;
  // 「いま募集中」ではないもの（予告・準備中・実施予定）は載せない
  const NOT_YET = /予告|【準備中】|実施予定/;
  // 締切が半年より先のものは、日付の読み違いの疑いがあるので載せない
  const MAX_DAYS = 180;
  const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');

  let all = [];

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
      const n = daysLeft(i.date);
      addCell(tr, `${jpDate(i.date)}（${n <= 0 ? '今日まで' : `あと${n}日`}）`);
      addCell(tr, i.level);
      addCell(tr, i.org);
      const a = document.createElement('a');
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = i.title;
      addCell(tr, '', a);
      rowsEl.appendChild(tr);
    }
    $('pcTable').hidden = !list.length;
    const total = all.length;
    $('pcStatus').textContent = total
      ? `${list.length}件を出しています（全${total}件。締切が近い順。${jpDate(today)}現在）`
      : '募集中の案件を読み取れませんでした。しばらくしてからもう一度開くか、元のページ（e-Gov・各自治体）で探してください。';
  };

  const load = async () => {
    const items = [];
    const [gov, loc] = await Promise.allSettled([
      fetch('/api/public-comments?all=1').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))),
      fetch('/data/state/pubcom-open.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))),
    ]);
    const failed = [];
    if (gov.status === 'fulfilled') {
      for (const i of gov.value.items || []) {
        if (!i.date || i.date < today || !isWebUrl(i.url)) continue;
        items.push({ level: '国', pref: '', org: String(i.agency || '').replace(/\s*(?:Tel|TEL|電話)[：:\s].*$/, '').replace(/[\s（(]*0\d{1,4}-\d{1,4}-\d{3,4}.*$/, '').trim() || '国の省庁', title: i.title, url: i.url, date: i.date });
      }
    } else failed.push('国（e-Gov）');
    if (loc.status === 'fulfilled') {
      for (const [id, list] of Object.entries(loc.value.items || {})) {
        const meta = local(id);
        for (const i of list) {
          if (!i.deadline || i.deadline < today || !isWebUrl(i.url)) continue;
          items.push({ ...meta, title: i.title, url: i.url, date: i.deadline });
        }
      }
    } else failed.push('自治体');
    const seen = new Set();
    const uniq = items.filter((i) => { const k = `${i.org}\n${i.title}`; if (GENERIC.test(i.title) || NOT_YET.test(i.title) || daysLeft(i.date) > MAX_DAYS || seen.has(k)) return false; seen.add(k); return true; });
    items.length = 0; items.push(...uniq);
    items.sort((a, b) => a.date.localeCompare(b.date) || a.org.localeCompare(b.org, 'ja'));
    all = items;
    const sel = $('pcPref');
    for (const p of PREFS.filter((x) => items.some((i) => i.pref === x))) {
      const o = document.createElement('option'); o.value = p; o.textContent = p; sel.appendChild(o);
    }
    render();
    if (failed.length) $('pcStatus').textContent += `（${failed.join('・')}の分は読み込めませんでした）`;
  };

  ['pcLevel', 'pcPref', 'pcWord'].forEach((id) => $(id).addEventListener('input', render));
  $('pcFilter').addEventListener('submit', (e) => e.preventDefault());
  load();
})();
