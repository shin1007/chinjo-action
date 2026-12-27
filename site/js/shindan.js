// 昔のリンク（/#themes・/#cost・/#before・/#before-h）で来た人を、移した先の陳情・請願のページ（/chinjo）へ送る。
// 陳情・請願の詳しい内容は、2026-12-27 にトップから /chinjo へ移した。外に貼られたリンクが切れないようにする
(() => {
  const MOVED = { themes: 'themes', cost: 'cost', before: 'before', 'before-h': 'before-h', flow: 'flow' };
  const id = location.hash.slice(1);
  if (MOVED[id]) location.replace(`/chinjo#${MOVED[id]}`);
})();
// 「比較表」（/#compare）へのリンクで来たときは、よくある質問の中の表を開く
(() => {
  const open = () => {
    if (location.hash !== '#compare') return;
    const t = document.querySelector(location.hash);
    const d = t && (t.matches('details') ? t : t.querySelector('details'));
    if (d) d.open = true;
  };
  open();
  window.addEventListener('hashchange', open);
})();
// 「迷ったとき」の質問（トップ /#lost）。2〜3問で、4つの方法のどれが合うかを1つ出す。
// 結果の名前・届け先・費用は、上の4枚のカード（templates/pillars.json から作られる）から読む。ここに同じ文を書かない。
// 質問に答えた内容は保存も送信もしない。
(() => {
  const root = document.getElementById('shindan');
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const qEl = $('shindanQ'), optsEl = $('shindanOpts'), resEl = $('shindanResult'), backBtn = $('shindanBack'), resetBtn = $('shindanReset');
  // 質問の木。next は次の質問、end は結果（4つの方法のどれか＝カードの href）。why は、その結果になった理由の一文
  const TREE = {
    q1: { q: '言いたいのは、役所が「案」を出して意見を募集している、計画や条例のことですか？', opts: [
      { t: 'はい、募集中の案について言いたい', end: '/public-comment', why: '募集中の案には、「パブコメ」で意見を出せます。募集期間内だけ出せます。' },
      { t: 'いいえ、ほかのことです', next: 'q2' },
      { t: 'わかりません', next: 'q2' }] },
    q2: { q: '変えたいこと・伝えたいことは、どれがいちばん近いですか？', opts: [
      { t: '地域のルール（条例）や予算、国への意見書など、議会に決めてほしい', next: 'q3' },
      { t: '窓口の対応や案内の書き方など、役所の担当課が自分で直せること', end: '/iken', why: '担当課の判断で直せることは、議会を通さず、役所に直接「要望書」で伝えられます。' },
      { t: '自分や家族の事情を、議員に直接知ってもらいたい', end: '/letter', why: '個人の事情は、公開されない「議員への手紙」で、議員ひとりに伝えられます。' },
      { t: 'どれも違う・わからない', end: 'none' }] },
    q3: { q: '議会に出す方法は2つあります。議員に名前を貸してもらう「請願」（紹介議員が必要）と、誰でも出せる「陳情」です。名前を貸してくれそうな議員はいますか？', opts: [
      { t: 'はい、頼めそうな議員がいる', end: '/chinjo', why: '紹介議員がいれば「請願」にできます。請願は法律にもとづいて審査されます。' },
      { t: 'いいえ・わからない', end: '/chinjo', why: '紹介議員がいなくても、「陳情」なら誰でも出せます。紹介議員を探したいときは、「議員への手紙」も使えます。' }] },
  };
  const path = [];  // 選んだ道すじ（[{node, i}]）。「1つ前にもどる」に使う
  const card = (href) => document.querySelector(`.pillar-card a[href="${href}"]`);
  const txt = (a, cls) => { const e = a && a.querySelector(cls); return e ? e.textContent : ''; };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

  const showQuestion = (id, focus = true) => {
    const n = TREE[id];
    resEl.hidden = true; resEl.textContent = '';
    qEl.hidden = optsEl.hidden = false;
    qEl.textContent = n.q;
    optsEl.textContent = '';
    n.opts.forEach((o, i) => {
      const li = el('li');
      const b = el('button', o.t, 'btn shindan-opt');
      b.type = 'button';
      b.addEventListener('click', () => { path.push({ id, i }); o.end ? showResult(o) : showQuestion(o.next); });
      li.append(b); optsEl.append(li);
    });
    backBtn.hidden = !path.length; resetBtn.hidden = !path.length;
    if (focus) qEl.focus({ preventScroll: true });
  };

  const showResult = (o) => {
    qEl.hidden = optsEl.hidden = true;
    resEl.textContent = '';
    if (o.end === 'none') {
      resEl.append(el('p', 'ぴったりの方法が見つからないときは、上の4つの方法の説明を読み比べるか、下の表で7つの手段を比べてください。', 'shindan-why'));
      const a = el('a', '4つの方法を見る', 'btn btn-primary'); a.href = '#pillar-choose-h'; resEl.append(a);
    } else {
      const c = card(o.end);
      resEl.append(el('p', 'あなたに合うのは、これです', 'shindan-lead'), el('p', txt(c, '.pillar-name'), 'shindan-name'), el('p', o.why, 'shindan-why'),
        el('p', txt(c, '.pillar-who'), 'small'), el('p', txt(c, '.pillar-cost'), 'small'));
      const a = el('a', `${txt(c, '.pillar-name')}を見る →`, 'btn btn-primary'); a.href = o.end; resEl.append(a);
      const r = el('p', '', 'small');
      const ra = el('a', '住んでいる地域を入れる'); ra.href = '#topRegionBox-q';
      r.append(ra, '（上の入力欄）と、その地域での扱いが、4つのカードに出ます。');
      resEl.append(r, el('p', '方法は1つとは限りません。内容によっては、ほかの方法と合わせて使えます。', 'small'));
    }
    resEl.hidden = false; backBtn.hidden = false; resetBtn.hidden = false;
    resEl.setAttribute('tabindex', '-1'); resEl.focus({ preventScroll: true });
  };

  backBtn.addEventListener('click', () => {
    const last = path.pop();  // 最後に答えた質問を、選び直せるように開く
    showQuestion(last ? last.id : 'q1');
  });
  resetBtn.addEventListener('click', () => { path.length = 0; showQuestion('q1'); });

  root.hidden = false;  // JavaScript が使えるときだけ出す。使えないときは、下の表で比べられる
  showQuestion('q1', false);
})();
