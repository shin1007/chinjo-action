// 陳情の内容のあらまし（/<テーマ>/easy）：分類ごとの折りたたみを、まとめて開閉する。印刷するときは全部開く。
// 項目名・説明の言葉で絞り込む欄：合う項目だけを出し、合う項目のある分類を開く（欄を空にすると、絞り込む前の開き方に戻す）。
(function () {
  var groups = document.querySelectorAll('details.sum-group');
  if (!groups.length) return;
  var tools = document.querySelector('.sum-tools');
  var setAll = function (open) { groups.forEach(function (d) { d.open = open; }); };
  var q = document.getElementById('sum-q');
  var count = document.getElementById('sum-count');
  var items = document.querySelectorAll('.sum-item');
  var saved = null;
  // 全角・半角、大文字・小文字、空白の違いを無視して比べる
  var norm = function (t) { return String(t || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ''); };
  var filter = function () {
    var words = (q.value || '').normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      items.forEach(function (it) { it.hidden = false; });
      groups.forEach(function (g, i) { g.hidden = false; if (saved) g.open = saved[i]; });
      saved = null;
      count.textContent = '';
      return;
    }
    if (!saved) saved = Array.prototype.map.call(groups, function (g) { return g.open; });
    var hit = 0;
    groups.forEach(function (g) {
      var n = 0;
      g.querySelectorAll('.sum-item').forEach(function (it) {
        var t = norm(it.textContent);
        var ok = words.every(function (w) { return t.indexOf(norm(w)) >= 0; });
        it.hidden = !ok;
        if (ok) n++;
      });
      g.hidden = n === 0;
      g.open = n > 0;
      hit += n;
    });
    count.textContent = hit ? hit + '件が見つかりました（全' + items.length + '件）' : '合う項目がありません。別の言葉を試すか、欄を空にしてください。';
  };
  if (q) q.addEventListener('input', filter);
  if (tools) {
    tools.hidden = false;
    tools.addEventListener('click', function (e) {
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-sum');
      if (k) {
        if (q && q.value) { q.value = ''; filter(); }
        setAll(k === 'open');
      }
    });
  }
  // 分類の中の項目へ直接リンクされたとき（#id）は、その分類を開く
  var openFor = function () {
    var el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    var d = el && el.closest && el.closest('details.sum-group');
    if (d) d.open = true;
  };
  openFor();
  window.addEventListener('hashchange', openFor);
  window.addEventListener('beforeprint', function () { setAll(true); });
})();
