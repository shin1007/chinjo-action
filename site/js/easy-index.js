// 陳情の内容のあらまし（/<テーマ>/easy）：分類ごとの折りたたみを、まとめて開閉する。印刷するときは全部開く。
(function () {
  var groups = document.querySelectorAll('details.sum-group');
  if (!groups.length) return;
  var tools = document.querySelector('.sum-tools');
  var setAll = function (open) { groups.forEach(function (d) { d.open = open; }); };
  if (tools) {
    tools.hidden = false;
    tools.addEventListener('click', function (e) {
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-sum');
      if (k) setAll(k === 'open');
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
