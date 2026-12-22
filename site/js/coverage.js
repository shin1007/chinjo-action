// 人口カバー率（/coverage）。site/data/coverage.json（node scripts/intake/intake.js coverage で作る）を読んで表と一覧を出す
(() => {
  const $ = (id) => document.getElementById(id);
  const pct = (x) => (x.total ? (100 * x.pop / x.total) : 0).toFixed(1);
  const fmt = (n) => n.toLocaleString('ja-JP');
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const LABEL = { c: '陳情', y: '要望', p: 'パブコメ' };

  fetch('/data/coverage.json').then((r) => r.json()).then((d) => {
    const [y, m, dd] = d.asOf.split('-').map(Number);
    $('cov-asof').textContent = `${y}年${m}月${dd}日時点（人口は${d.population_as_of.slice(0, 4)}年1月1日現在）`;
    renderTable(d.kinds);
    setupList(d.rows, d.prefs);
  }).catch(() => { $('cov-asof').textContent = '読み込めませんでした。時間をおいて開き直してください。'; });

  fetch('/data/verify-summary.json').then((r) => r.json()).then((v) => {
    const [y, m, dd] = v.checked_at.split('-').map(Number);
    $('cov-verify').textContent = `出典の照合（${y}年${m}月${dd}日）：根拠にした公式サイトのページ ${v.total.toLocaleString('ja-JP')} 件のうち、${v.ok.toLocaleString('ja-JP')} 件で根拠を確かめました。一文が見つからなかったもの ${v.missing} 件・ページを開けなかったもの ${v.unreachable} 件は、調べ直しています。毎月と、議員の改選のあとに確かめ直します。`;
  }).catch(() => {});

  function cell(x) {
    const td = el('td');
    const m = el('meter'); m.min = 0; m.max = 100; m.value = Number(pct(x));
    m.setAttribute('aria-label', `${pct(x)}%`);
    td.append(m, el('span', ` ${pct(x)}%`), el('br'), el('span', `${fmt(x.n)} / ${fmt(x.of)}`, 'small'));
    return td;
  }
  function renderTable(k) {
    const t = el('table', null, 'cost-table');
    const h = el('tr'); ['', '都道府県', '市区町村'].forEach((s) => h.append(el('th', s)));
    t.append(el('thead')); t.tHead.append(h);
    const b = el('tbody');
    const rows = [
      ['陳情（議会）：出し方までわかる', 'chinjo', 'known'], ['陳情（議会）：案内ページはある', 'chinjo', 'page'],
      ['要望（首長）：出し方までわかる', 'yobo', 'known'], ['要望（首長）：案内ページはある', 'yobo', 'page'],
      ['パブリックコメントのページ', 'pubcom', 'page'],
    ];
    for (const [label, kind, lv] of rows) {
      const tr = el('tr'); tr.append(el('th', label), cell(k.pref[kind][lv]), cell(k.municipality[kind][lv])); b.append(tr);
    }
    t.append(b);
    $('cov-table').replaceChildren(t);
  }

  // 事務局・担当課に電話やメールで聞くときの文（公式サイトに書かれていないことだけを聞く）
  function askText(kind, name, isPref) {
    if (kind === 'c') {
      const to = `${name}議会事務局`;
      return [`${to}　ご担当者様`, '',
        '陳情の出し方についてお尋ねします。公式サイトの案内を読みましたが、わからなかった点です。',
        `1．${isPref ? '都道府県' : '市（町・村）'}の外に住む人が郵送で出した陳情は、審査されますか。それとも、審査はされず議員に配られるだけですか。`,
        '2．郵送・電子メール・電子申請で受け付けていますか。',
        '3．提出の締切と、必要な部数を教えてください。',
        '4．陳情者の住所・氏名は、会議録や議会のホームページで公開されますか。',
        '5．審査の結果は、陳情者に知らせてもらえますか。',
        '', 'お答えの日付と、わかったことを、「議会への出し方を確かめるページ」（/kakunin）から匿名で知らせます（担当者のお名前は書きません）。'].join('\n');
    }
    if (kind === 'y') {
      const to = isPref ? `${name}の知事あて要望の担当課（広聴・秘書など）` : `${name}の市民の声・要望の担当課（広聴・秘書など）`;
      return [`${to}　ご担当者様`, '',
        '知事・市区町村長あての要望の出し方についてお尋ねします。公式サイトの案内を読みましたが、わからなかった点です。',
        '1．郵送・電子メール・電子申請で受け付けていますか。送り先の部署はどこですか。',
        '2．その自治体に住んでいない人（在勤・在学でない人）の要望も受け付けていますか。',
        '3．回答はもらえますか。氏名は公開されますか。'].join('\n');
    }
    return '';
  }

  // わからないこと。未確認＝まだ調べていない／不明＝調べたが記載がなかった
  function unknowns(r, kind) {
    const out = [];
    const n = r[5] || '';
    if (!kind || kind === 'c') {
      if (r[2] === 0) out.push(n.includes('c') ? '陳情：案内ページが不明（調べたが専用のページがなかった）' : '陳情：案内ページが未確認（まだ調べていない）');
      else if (r[2] === 1) out.push(n.includes('c') ? '陳情：出し方が不明（案内ページを調べたが、扱いの記載がなかった）' : '陳情：出し方が未確認（案内ページはあるが、扱いはまだ読めていない）');
    }
    if (!kind || kind === 'y') {
      if (r[3] === 0) out.push(n.includes('y') ? '要望：案内ページが不明（調べたが記載がなかった）' : '要望：案内ページが未確認（まだ調べていない）');
      else if (r[3] === 1) out.push(n.includes('y') ? '要望：出し方が不明（案内ページを調べたが、扱いの記載がなかった）' : '要望：出し方が未確認（案内ページはあるが、扱いはまだ読めていない）');
    }
    if ((!kind || kind === 'p') && !r[4]) out.push('パブコメ：一覧のページが未確認（まだ調べていない）');
    return out;
  }
  const KIND_OF = (text) => ({ 陳: 'c', 要: 'y', パ: 'p' })[text[0]];

  function setupList(rows, prefs) {
    const prefSel = $('cov-pref');
    for (const p of prefs) prefSel.append(new Option(p, p));
    const q = new URLSearchParams(location.search);
    if (q.get('pref')) prefSel.value = q.get('pref');
    if (['c', 'y', 'p'].includes(q.get('kind'))) $('cov-kind').value = q.get('kind');
    let shown = 50;
    const draw = () => {
      const pref = prefSel.value; const kind = $('cov-kind').value;
      const list = rows.filter((r) => (!pref || r[0].startsWith(pref + '/')) && unknowns(r, kind).length);
      $('cov-count').textContent = `わからないことがある自治体：${list.length} 件（人口 ${fmt(list.reduce((a, r) => a + r[1], 0))} 人分）。人口の多い順です。`;
      const tb = $('cov-list').tBodies[0]; tb.replaceChildren();
      for (const r of list.slice(0, shown)) {
        const [pf, nm] = r[0].split('/');
        const name = nm === '@' ? pf : `${pf} ${nm}`;
        const tr = el('tr');
        const us = unknowns(r, kind);
        const td0 = el('td', null, 'small');
        us.forEach((u, j) => { if (j) td0.append(el('br')); td0.append(u); });
        const k0 = KIND_OF(us[0]);
        const a = el('a', '知らせる');
        const target = k0 === 'c' ? `${nm === '@' ? pf : nm}議会` : k0 === 'y' ? `${nm === '@' ? pf + '知事' : nm + '長'}あての要望` : `${nm === '@' ? pf : nm}のパブリックコメント`;
        a.href = `/feedback?quick=1&kind=council_procedure&target=${encodeURIComponent((name + '：' + target).slice(0, 100))}&ask=${encodeURIComponent('出し方の案内ページの URL を教えてください')}#fb-form`;
        tr.append(el('td', name), el('td', fmt(r[1])), td0);
        const td = el('td', null, 'wrap'); td.append(a);
        for (const u of us) {
          const k = KIND_OF(u);
          const ask = askText(k, nm === '@' ? pf : nm, nm === '@');
          if (!ask) continue;
          const label = `${LABEL[k]}：事務局に聞く文をコピー`;
          const c = el('button', label, 'btn btn-small cov-copy');
          c.type = 'button';
          c.addEventListener('click', () => {
            const done = () => { c.textContent = 'コピーしました'; setTimeout(() => { c.textContent = label; }, 2500); };
            (navigator.clipboard ? navigator.clipboard.writeText(ask) : Promise.reject()).then(done).catch(() => { window.prompt('コピーして使ってください', ask); });
          });
          td.append(' ', c);
        }
        tr.append(td);
        tb.append(tr);
      }
      $('cov-more').hidden = list.length <= shown;
    };
    prefSel.addEventListener('change', () => { shown = 50; draw(); });
    $('cov-kind').addEventListener('change', () => { shown = 50; draw(); });
    $('cov-more').addEventListener('click', () => { shown += 100; draw(); });
    draw();
  }
})();
