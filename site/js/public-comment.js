(() => {
  // 自治体の意見募集の案内（wizard.js の .pubcom-local）：分類別 RSS がある自治体だけ、いま募集中の案件を出す。なければ何も出さない
  const escLocal = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // /public-comment の絞り込み（?level=&pref=&q=）。都道府県は区分と都道府県で、市区町村は「都道府県 市区町村」の名前で絞る
  const listUrl = (id) => {
    const [pref, key] = String(id).split('/');
    return key === '@' ? `/public-comment?level=${encodeURIComponent('都道府県')}&pref=${encodeURIComponent(pref)}` : `/public-comment?q=${encodeURIComponent(`${pref} ${key}`)}`;
  };
  const fillLocal = async (el) => {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    try {
      const r = await fetch(`/api/local-public-comments?id=${encodeURIComponent(el.dataset.id)}`);
      if (!r.ok) return;
      const { items, via, checked, total } = await r.json();
      if (!Array.isArray(items) || !items.length) return;
      el.innerHTML = `<br><small>いま募集中の案件（${via === 'weekly' ? `週1回、意見募集のページや新着のお知らせを機械で調べています（${escLocal(checked)}時点）` : '自治体の RSS から自動で読み取り'}。締切は案件のページの記載。出す前に必ずページで確かめてください）：</small><ul class="pubcom-results">${items.map((i) => `<li><a href="${escLocal(i.url)}" target="_blank" rel="noopener">${escLocal(i.title)}</a><small>締切：${escLocal(i.deadline)}</small></li>`).join('')}</ul>${total > items.length ? `<small><a href="${listUrl(el.dataset.id)}" target="_blank" rel="noopener">この自治体の募集中の案件を、あと${total - items.length}件ふくめて一覧で見る（${total}件）</a></small>` : ''}`;
    } catch (e) { /* 出せなければ何も出さない */ }
  };
  const scanLocal = () => document.querySelectorAll('.pubcom-local:not([data-done])').forEach(fillLocal);
  scanLocal();
  new MutationObserver(scanLocal).observe(document.body, { childList: true, subtree: true });

  // 作成画面（#wzPubcom）には、テーマの語（THEME.pubcomKeywords）で絞った国の募集中の案件を出す
  const own = document.getElementById('wzPubcom');
  if (own && window.THEME && Array.isArray(window.THEME.pubcomKeywords)) {
    own.dataset.keywords = window.THEME.pubcomKeywords.join(',');
    own.hidden = false;
  }
  // 案件で埋めるのは、テーマの語を持つ欄だけ（同じ見た目の #wzParty 政党の窓口の案内は書き換えない）
  const feeds = document.querySelectorAll('.pubcom-feed[data-keywords]:not([hidden])');
  if (!feeds.length) return;

  const esc = (value) => String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));

  const render = (feed, items) => {
    // 件名がテーマの語に合う案件がないときは、欄ごと出さない
    if (!items.length) {
      feed.hidden = true;
      return;
    }
    feed.innerHTML = `<p class="pubcom-label">いま意見を出せる、国の意見募集（e-Gov。件名にテーマの語がある案件を自動で出しています）</p><ul class="pubcom-results">${
      items.map((item) => `<li><a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a>${
        item.deadline || item.agency
          ? `<small>${item.deadline ? `締切：${esc(item.deadline)}` : ''}${item.deadline && item.agency ? ' ／ ' : ''}${item.agency ? `所管：${esc(item.agency)}` : ''}</small>`
          : ''
      }</li>`).join('')
    }</ul>`;
  };

  feeds.forEach(async (feed) => {
    const keywords = feed.dataset.keywords || '';
    try {
      const response = await fetch(`/api/public-comments?keywords=${encodeURIComponent(keywords)}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      render(feed, Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      console.warn('関連するパブリックコメントを表示できませんでした。', error);
      feed.hidden = true;
    }
  });
})();
