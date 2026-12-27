// 陳情・請願のページ（/chinjo）の紹介GIF（2026-12-27 にトップから移した）。開くたびに最初から再生する。
// GIF は1回だけ読み込んで取っておき、開くたびに新しい blob の URL を作って入れ直す（同じ URL のままだと続きから流れる）。
// 縦長の画面（スマホ）では縦長の GIF を使う。
(() => {
  const box = document.querySelector('.lead-howto');
  if (!box) return;
  const img = box.querySelector('img');
  const tall = window.matchMedia('(orientation: portrait) and (max-width: 700px)');
  const cache = {};
  let current = '';
  const pick = () => (tall.matches ? { src: '/img/mail-howto-tall.gif?v=a2dfb003', w: 540, h: 960 } : { src: '/img/mail-howto.gif?v=cbf82a26', w: 960, h: 540 });
  async function play() {
    const g = pick();
    img.width = g.w;
    img.height = g.h;
    try {
      cache[g.src] = cache[g.src] || await fetch(g.src).then((r) => r.blob());
      if (current) URL.revokeObjectURL(current);
      current = URL.createObjectURL(cache[g.src]);
      img.src = current;
    } catch {
      img.src = `${g.src}${g.src.includes('?') ? '&' : '?'}t=${Date.now()}`; // 読み込めないときは、URL を変えて読み直す
    }
  }
  box.addEventListener('toggle', () => { if (box.open) play(); });
})();

// 「費用の目安」へのリンク（/chinjo#cost、昔の /#cost）で来たときは、費用の枠を開く
(() => {
  const open = () => {
    const t = location.hash === '#cost' && document.getElementById('cost');
    if (t && t.tagName === 'DETAILS') t.open = true;
  };
  open();
  window.addEventListener('hashchange', open);
})();
