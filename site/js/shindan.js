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
