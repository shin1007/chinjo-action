// 「どこまで進んだか」を数える（離脱の見直し用）。送るのは、画面の名前（例：wizard の「council」）だけ。
// 入力した文字・選んだ内容・自治体名・氏名は、送らない。Cookie も使わない。
// 送り先は閲覧数の計測と同じ Vercel Web Analytics（/privacy の表に書いてある）。1回の表示で、同じ名前は1回だけ。
(function () {
  const seen = new Set();
  // Vercel の読み込みより先に呼ばれても取りこぼさない（Vercel の公式の書き方と同じ）
  if (!window.va) { window.va = function () { (window.vaq = window.vaq || []).push(arguments); }; }
  window.Reach = {
    step(flow, name) {
      const key = `${flow}:${name}`;
      if (seen.has(key)) return;
      seen.add(key);
      try { window.va('event', { name: `reach_${flow}`, data: { step: String(name) } }); } catch (e) { /* 数えられなくても、画面の動きには関係させない */ }
    },
  };
})();
