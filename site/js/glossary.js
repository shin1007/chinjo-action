// 専門用語の「？」ボタン。用語と説明はこのファイルの TERMS だけに書く（正本は1か所）。
// 対象のページ（scripts/tools/pages.js の GLOSSARY_PAGES）の本文で、用語が最初に出てくる所に、「？」ボタンを付ける。
// 押すと、その段落の下に短い説明が開く（もう一度押すか Esc で閉じる）。見出し・リンク・ボタン・入力欄の中には付けない。
(() => {
  const TERMS = [
    ['紹介議員', '請願を議会に取り次いでくれる議員のことです。請願は、紹介議員がいないと出せません。'],
    ['継続審査', '議会がすぐに結論を出さず、次の会議でも話し合いを続けることです。不採択とは違います。'],
    ['採択', '議会が、その願い出の内容を認めることです。認められると、正式な記録に残ります。'],
    ['意見書', '議会が、国や関係する役所に意見を送る文書です（地方自治法第99条）。'],
    ['開示請求', '役所が持っている書類（予算や件数など）を、見せてほしいと求める手続です。意見を伝える方法ではありません。'],
    ['パブコメ', 'パブリックコメントの略です。役所が計画や条例の案を決める前に、広く意見を聞く手続です。'],
    ['請願', '紹介議員を通じて議会に出す願い出です。法律にもとづいて審査されます。'],
    ['陳情', '住民が議会に「こうしてほしい」と正式に伝える手続です。紹介議員は要りません。'],
    ['条例', '市区町村や都道府県が、議会で決める地域のルールです。'],
  ];
  const main = document.querySelector('main');
  if (!main) return;
  const SKIP = 'a, button, summary, h1, h2, h3, h4, h5, h6, label, script, style, textarea, input, select, noscript, .hero-crumb, .page-toc, .gl-pop, [data-no-gloss]';
  const BLOCK = 'p, li, dd, td, th, div';
  // 「陳情書」「請願書」の途中には付けない（語がそこで切れるため）
  const re = new RegExp(`(${TERMS.map(([t]) => t).join('|')})(?![書者人])`);
  const done = new Set();
  const found = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && !n.parentElement.closest(SKIP) && re.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) found.push(n);
  let seq = 0;
  found.forEach((node) => {
    // 1つの文章の中に、まだ付けていない用語が複数あれば、順に付ける（最初に出た所だけ）
    let cur = node;
    for (;;) {
      if (done.size === TERMS.length) return;
      const m = cur.nodeValue.match(new RegExp(`(${TERMS.filter(([t]) => !done.has(t)).map(([t]) => t).join('|')})(?![書者人])`));
      if (!m) return;
      const term = m[1];
      done.add(term);
      const after = cur.splitText(m.index + term.length);
      const id = `gl-${++seq}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gl-q';
      btn.textContent = '？';
      btn.setAttribute('aria-label', `「${term}」の意味を見る`);
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', id);
      cur.parentNode.insertBefore(btn, after);
      const pop = document.createElement('span');
      pop.className = 'gl-pop';
      pop.id = id;
      pop.setAttribute('role', 'note');
      pop.hidden = true;
      const b = document.createElement('b');
      b.textContent = `${term}とは：`;
      pop.append(b, TERMS.find(([t]) => t === term)[1]);
      (btn.closest(BLOCK) || btn.parentElement).append(pop);
      btn.addEventListener('click', () => {
        const open = pop.hidden;
        pop.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
      });
      cur = after;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.gl-pop:not([hidden])').forEach((p) => {
      p.hidden = true;
      const q = document.querySelector(`.gl-q[aria-controls="${p.id}"]`);
      if (q) { q.setAttribute('aria-expanded', 'false'); q.focus(); }
    });
  });
})();
