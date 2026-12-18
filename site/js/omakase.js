// おまかせ：テーマを1つ決め（選ばなければくじ）、そのテーマの陳情を引き、住民以外の郵送を受け付ける人口の多い議会3つに
// 同じ陳情を出す分を、1つのPDFにまとめる。議会の候補は data/omakase.js（node scripts/intake/intake.js export が受け付け方のDBから作る）。
// テーマごとに文面のデータ（asks・template）が違うので、テーマのデータを読み込み、makePetition（petition.js）で文面の道具を作る。
// サーバーには何も送らない（住所・氏名はブラウザの中だけで使う）
(() => {
  const { esc, flash } = window.Common;
  const $ = (id) => document.getElementById(id);

  const THEMES = [
    ['kodomo', '子どもを守る'], ['dansei', '男女平等'], ['nihonjin', '日本人を守る'],
    ['shiho', '司法への参加'], ['kenko', '国民の健康'], ['sonota', 'その他（税・教育）'],
  ];
  const SETS = 3; // 議会の数
  const PER_SET = 5; // 1つの議会に出す陳情の数（1つの議会に一度に出すのは5件までがおすすめ。送付状と合わせて100gの切手で送れる）
  const STALE_DAYS = 90;

  // ---------- 読み込み ----------
  const loadScript = (src) => new Promise((ok, ng) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { s.remove(); ok(); };
    s.onerror = () => ng(new Error(`${src} を読み込めませんでした`));
    document.head.appendChild(s);
  });
  // まとめて遅延読み込みする（並行に読み、同じ組は二重に読まない。失敗したら次回やり直せるよう記録を捨てる）
  const groups = {};
  const loadGroup = (name, srcs) => {
    if (!groups[name]) {
      groups[name] = Promise.all(srcs.map(loadScript)).then(() => undefined, (e) => { delete groups[name]; throw e; });
    }
    return groups[name];
  };
  // くじ用：全国の自治体・議会・役所のデータ（くじを引くまで使わない）
  const ensureDrawData = () => loadGroup('draw', ['/data/municipalities.js', '/data/councils.js', '/data/offices.js']);
  // PDF用：PDFを作るときだけ使うデータと道具
  const ensurePdfTools = () => loadGroup('pdf', ['/data/sites.js', '/data/tel.js', '/data/sessions.js', '/js/pdfdoc.js', '/js/figs.js', '/js/postage.js', '/js/send-memo.js']);
  // テーマの文面データを読み込む。asks-*.js は window.ASKS に足していく作りなので、空にしてから1テーマずつ読む
  const themes = {};
  async function ensureTheme(id) {
    if (themes[id]) return themes[id];
    window.ASKS = [];
    await loadScript(`/themes/${id}/asks-national.js`);
    await loadScript(`/themes/${id}/asks-local.js`);
    await loadScript(`/themes/${id}/template.js`);
    const asks = window.ASKS.slice();
    const template = window.TEMPLATE;
    const P = window.makePetition(asks, template);
    // 陳情として出せる項目（要望書向けは入れない）
    const pool = asks.filter((a) => P.usableFor(a, 'petition'));
    themes[id] = { id, name: THEMES.find(([k]) => k === id)[1], P, pool };
    return themes[id];
  }

  // ---------- くじ ----------
  // 重みをつけて、重ならないように n 個選ぶ
  function sample(list, n, weight = () => 1) {
    const left = [...list];
    const out = [];
    while (out.length < n && left.length) {
      const ws = left.map(weight);
      let r = Math.random() * ws.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < left.length - 1 && (r -= ws[i]) >= 0) i += 1;
      out.push(left.splice(i, 1)[0]);
    }
    return out;
  }

  // 住民以外の郵送を受け付けると、議会の公式案内か議会事務局の回答で確かめた議会だけが候補（data/omakase.js）。
  // review：審査される・受け付ける議会、distribute：議員に配付だけの議会。それぞれ人口の多い順に上位20
  function candidates(group) {
    return (((window.OMAKASE || {}).groups || {})[group] || []).map((r) => {
      const pl = window.Places.of(r.pref).find((x) => x.key === r.key);
      const office = window.Places.office(r.pref, r.key);
      return pl && office.address ? { ...r, council: pl.council, name: pl.name, office } : null;
    }).filter(Boolean);
  }
  // 審査される議会から1つ、配付だけの議会から2つ（data/omakase.js の pick）。足りなければもう一方から補う。
  // 人口の平方根に比例する確率で選ぶ（人口の多い議会が出やすいが、上位の議会に偏りすぎない）。同じ都道府県は重ならない
  function drawCouncils() {
    const pick = (window.OMAKASE || {}).pick || { review: 1, distribute: 2 };
    const pools = { review: candidates('review'), distribute: candidates('distribute') };
    const out = [];
    const take = (g) => {
      const left = pools[g].filter((x) => !out.some((c) => c.pref === x.pref));
      const [c] = sample(left, 1, (x) => Math.sqrt(x.pop));
      if (c) out.push(c);
      return !!c;
    };
    for (const g of ['review', 'distribute']) for (let i = 0; i < pick[g]; i += 1) take(g);
    while (out.length < SETS && (take('review') || take('distribute')));
    return out.slice(0, SETS);
  }

  // 陳情の内容。札（研究の裏づけ・実施例・費用が少ない）の多い項目ほど出やすくする
  const drawItems = (t, n, avoid = []) => sample(t.pool.filter((a) => !avoid.includes(a.id)), n, (a) => 1 + window.Common.tagsOf(a).length).map((a) => a.id);

  // theme：テーマの id、items：項目の id の並び（3つの議会に同じものを出す）
  const state = { councils: [], theme: '', items: [] };

  // テーマは画面の選択に従う。「おまかせ」ならくじ（引き直すときは、いまと違うテーマにする）
  const pickTheme = () => $('omTheme').value || sample(THEMES.map(([k]) => k).filter((k) => k !== state.theme), 1)[0];
  async function drawItemsFor(id) {
    const t = await ensureTheme(id);
    state.theme = id;
    state.items = drawItems(t, PER_SET);
  }

  // ---------- 文面 ----------
  const sender = window.Common.bindSender($('omSender'), () => { if (state.items.length) renderTexts(); });
  const formFor = (key) => {
    const fd = new FormData();
    fd.append('items', key);
    fd.append('kind', 'petition');
    fd.append('story', '');
    ['address', 'name', 'tel'].forEach((k) => fd.append(k, ''));
    return fd;
  };
  const textOf = (i, key) => {
    const { P } = themes[state.theme];
    return P.withSender(P.build(formFor(key), state.councils[i].council, [key]), sender);
  };
  const docsOf = (i) => state.items.map((k) => textOf(i, k));

  // ---------- 画面 ----------
  const ymd = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : ''; };
  const isStale = (d) => { const t = Date.parse(d || ''); return !Number.isNaN(t) && Date.now() - t > STALE_DAYS * 86400000; };
  // 住民以外の郵送の扱い（data/omakase.js の mail＝[住民, 住民以外]）
  const MAIL_LABEL = {
    review: '📮 住民以外の郵送も、持参と同じく審査されます',
    accept: '📮 住民以外の郵送も受け付けます（委員会で審査するか、議員への配付にするかは、内容によって議会が決めます）',
    distribute: '📮 住民以外の郵送も受け付けます。委員会の審査はされず、議員に配付されます（議員には読んでもらえます）',
  };
  const mailLabel = (c) => MAIL_LABEL[c.mail[1]] || MAIL_LABEL.accept;
  const ROUTE = { official_site: '議会の公式案内', office_reply: '議会事務局の回答' };

  function renderSets() {
    const t = themes[state.theme];
    $('omCouncils').innerHTML = state.councils.map((c, i) => {
      const from = ROUTE[c.route] || '公式の案内';
      return `<li class="om-set">
        <h4>${esc(c.council)}<small>　人口 ${c.pop.toLocaleString('ja-JP')}人</small></h4>
        <p class="hint-sm">${esc(mailLabel(c))}（${esc(ymd(c.at))}に${esc(from)}で確認${isStale(c.at) ? '。<b>3か月以上前なので、出す前に議会事務局に確かめてください</b>' : ''}）。
          ${c.quote ? `${esc(from)}：「${esc(c.quote)}」` : ''} ${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">案内のページを開く</a>` : ''}</p>
        <details class="om-texts"><summary>この議会に出す文面を見る（${state.items.length}通）</summary><div data-texts="${i}"></div></details>
      </li>`;
    }).join('');
    $('omThemeName').textContent = t.name;
    $('omItems').innerHTML = state.items.map((k, j) => {
      const a = t.P.ITEMS[k];
      return `<li><b>${esc(a.label)}</b>${window.Common.scopeTag(a)}${window.Common.askTags(a)} <button type="button" class="btn btn-small" data-swap="${j}">別の内容に</button></li>`;
    }).join('');
    const o = window.OMAKASE || {};
    const tot = o.total || {};
    const pick = o.pick || {};
    $('omSource').textContent = `議会は、住民以外の郵送を受け付けると議会の公式案内か議会事務局の回答で確かめた議会から選んでいます。委員会で審査される（または審査されうる）${tot.review || ''}議会から${pick.review || 1}つ、議員に配付だけの${tot.distribute || ''}議会から${pick.distribute || 2}つで、それぞれ人口の多い上位20議会から選びます（人口は${ymd(o.population_as_of)}時点の住民基本台帳人口）。`;
    renderTexts();
    renderPreview();
  }
  // 文面を見る欄だけ作り直す（住所・氏名を直したときは、開いている欄を閉じずに中身だけ替える）
  function renderTexts() {
    document.querySelectorAll('[data-texts]').forEach((el) => {
      const i = Number(el.dataset.texts);
      el.innerHTML = docsOf(i).map((d) => `<pre class="om-pre">${esc(d)}</pre>`).join('');
    });
  }

  // PDFに入るもの（議会ごとの封筒の中身）を、作る前に見せる
  function renderPreview() {
    if (!state.items.length) return;
    const on = (id) => $(id).checked;
    const { P } = themes[state.theme];
    const iken = on('omIken') ? state.items.filter((k) => P.isNational(P.ITEMS[k])).length : 0;
    const parts = [on('omCover') ? '送付状1枚' : '', `陳情書${state.items.length}通`, iken ? `意見書の案${iken}通` : ''].filter(Boolean).join('・');
    const rows = state.councils.map((c) => `<li><b>${esc(c.council)}</b>あての封筒：${parts}</li>`).join('');
    const extra = [on('omLabels') ? '宛名ラベル' : '', on('omMemo') ? `出し方メモ（議会ごとに1つ。手元に残す）` : ''].filter(Boolean).join('、');
    $('omPreview').innerHTML = `<p><b>できあがるもの</b>（PDF 1つにまとまります）</p><ul>${rows}</ul>${extra ? `<p class="hint-sm">ほかに：${extra}</p>` : ''}<p class="hint-sm">陳情書の中身は、上の「文面を見る」で確かめられます。署名は、印刷したあとに手書きします。</p>`;
  }
  ['omCover', 'omIken', 'omLabels', 'omMemo'].forEach((id) => $(id).addEventListener('change', renderPreview));

  function setBusy(on, msg = '') {
    ['omDraw', 'omTheme', 'omRedrawCouncils', 'omRedrawSets', 'omPdf', 'omPrint'].forEach((id) => { $(id).disabled = on; });
    $('omStatus').textContent = msg;
  }
  async function run(fn) {
    setBusy(true, '読み込んでいます…');
    try {
      await fn();
      if (!state.councils.length) throw new Error('議会の候補のデータがありません');
      $('omResult').hidden = false;
      $('omDraw').textContent = '全部引き直す'; // 引いたあとは、この一番目立つボタンが「全部引き直す」になる（同じボタンを2つ並べない）
      renderSets();
      setBusy(false, '');
      // くじが出たら、PDFの道具を先に読んでおく（失敗は握りつぶす。PDFを作るときにやり直す）
      ensurePdfTools().then(() => window.PdfDoc.preload()).catch(() => {});
    } catch (e) {
      setBusy(false, `うまくいきませんでした：${e.message}`);
    }
  }

  const drawAll = async () => { await ensureDrawData(); state.councils = drawCouncils(); await drawItemsFor(pickTheme()); };
  $('omDraw').addEventListener('click', () => run(drawAll));
  $('omRedrawCouncils').addEventListener('click', () => run(async () => { await ensureDrawData(); state.councils = drawCouncils(); }));
  $('omRedrawSets').addEventListener('click', () => run(async () => { await drawItemsFor(pickTheme()); }));
  // くじのあとでテーマを選び直したら、内容だけ引き直す（議会はそのまま）
  $('omTheme').addEventListener('change', () => { if (state.items.length) run(async () => { await drawItemsFor(pickTheme()); }); });
  $('omItems').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-swap]');
    if (!b) return;
    const j = Number(b.dataset.swap);
    const [k] = drawItems(themes[state.theme], 1, state.items);
    if (!k) { flash('入れ替えられる内容がありません'); return; }
    state.items[j] = k;
    renderSets();
  });

  // ---------- PDF・印刷 ----------
  const checked = (id) => $(id).checked;
  const plain = (t) => t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]️?\s*/gu, '');

  function memoFor(c, pagesN) {
    const t = ((window.TEL || {})[c.pref] || {})[c.key];
    const site = ((window.SITES || {})[c.pref] || {})[c.key] || [];
    const p = window.Postage.estimate(pagesN);
    return {
      name: `${c.council}事務局`,
      page: site[1] || '',
      mail: plain(mailLabel(c)),
      denshi: false,
      tel: t ? `${t[1]}（${t[0] === 'gikai' ? '議会事務局' : '役所。「議会事務局につないでください」と伝える'}）` : '',
      address: c.office.address ? `〒${c.office.zip}　${c.office.address}${c.office.main ? '（役所の本庁舎。議会事務局が別の建物のこともある）' : ''}` : '',
      access: '',
      deadline: '',
      sessions: ((((window.SESSIONS || {})[c.pref] || {})[c.key]) || [])[0] || '',
      stamp: p.yen ? `${pagesN}枚・約${p.g}g → ${p.safe ? `${p.safe}円（${p.yen}円の境目に近いので1つ上の料金）` : `${p.yen}円`}` : `${pagesN}枚・約${p.g}g → 郵便局の窓口で出す`,
    };
  }

  async function makePdf() {
    await ensurePdfTools();
    const doc = await window.PdfDoc.create();
    const { P } = themes[state.theme];
    // 参考図表（figs.js）は、いま使っているテーマの項目を引く
    window.Petition = P;
    const pages = [];
    for (let i = 0; i < state.councils.length; i += 1) {
      const c = state.councils[i];
      const docs = docsOf(i);
      let n = 0;
      if (checked('omCover')) n += doc.addDocument(P.cover(c.council, docs, sender));
      for (let j = 0; j < docs.length; j += 1) {
        const key = state.items[j];
        n += doc.addDocument(docs[j]);
        if (window.Figs) await window.Figs.addTo(doc, [key]);
        if (checked('omIken') && P.isNational(P.ITEMS[key])) {
          const ik = P.ikensho(c.council, [key]);
          if (ik) n += doc.addDocument(ik);
        }
      }
      pages.push(n);
    }
    if (checked('omLabels')) {
      const rows = state.councils.map((c) => ({ council: c.council, ...c.office }));
      doc.addLabels(window.PdfDoc.SHEETS.plain, window.PdfDoc.labelItems(rows, sender, { to: 'chair', zaichu: true, from: true, back: true }));
    }
    if (checked('omMemo')) {
      for (let i = 0; i < state.councils.length; i += 1) {
        const text = window.SendMemo.build({
          kind: 'petition',
          count: state.items.length,
          titles: state.items.map((k) => P.ITEMS[k].label),
          councils: [memoFor(state.councils[i], pages[i])],
          figs: false,
        });
        doc.addDocument(text);
      }
    }
    return doc.bytes();
  }

  $('omPdf').addEventListener('click', async (e) => {
    if (!state.items.length) return;
    const btn = e.currentTarget;
    const label = btn.textContent;
    setBusy(true, 'PDFを作っています…（初めてのときは、フォントの読み込みで少し時間がかかります）');
    try {
      const bytes = await makePdf();
      const name = `omakase-${window.PdfDoc.today()}.pdf`;
      window.PdfDoc.download(bytes, name);
      setBusy(false, '保存しました。印刷して、陳情書に署名してから、議会ごとの封筒に入れてください。');
    } catch (err) {
      setBusy(false, `PDFを作れませんでした：${err.message}`);
    }
    btn.textContent = label;
  });
  $('omPrint').addEventListener('click', () => {
    if (!state.items.length) return;
    const texts = [];
    const { P } = themes[state.theme];
    for (let i = 0; i < state.councils.length; i += 1) {
      const docs = docsOf(i);
      if (checked('omCover')) texts.push(P.cover(state.councils[i].council, docs, sender));
      texts.push(...docs);
    }
    window.Common.printTexts(texts);
  });
})();
