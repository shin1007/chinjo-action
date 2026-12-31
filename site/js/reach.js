// 「どこまで進んだか」を数える（離脱の見直し用）。送るのは、イベント名（reach_wizard / reach_letter）と画面の名前（例：wizard の「council」）だけ。
// 入力した文字・選んだ内容・自治体名・氏名・IP は、送らない・残さない。Cookie も使わない。
// 送り先は Supabase の reach_events テーブル（supabase/schema.sql。anon は書き込めるだけで読めない）。1回の表示で、同じ名前は1回だけ。
(function () {
  const URL = 'https://oquuysfeistgpgrpeswq.supabase.co';
  const KEY = 'sb_publishable_IAXFoFaXZ3bjk-49Z-pD9w_SQZEgzXE';
  const FLOWS = ['wizard', 'letter'];
  const seen = new Set();
  window.Reach = {
    step(flow, name) {
      const step = String(name).toLowerCase();
      if (!FLOWS.includes(flow) || !/^[a-z0-9_-]{1,32}$/.test(step)) return;
      const key = `${flow}:${step}`;
      if (seen.has(key)) return;
      seen.add(key);
      try {
        // keepalive：ページを閉じる・移る直前でも送り切る。数えられなくても、画面の動きには関係させない
        fetch(`${URL}/rest/v1/reach_events`, {
          method: 'POST',
          keepalive: true,
          credentials: 'omit',
          headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ event: `reach_${flow}`, step }),
        }).catch(() => {});
      } catch (e) { /* 何もしない */ }
    },
  };
})();
