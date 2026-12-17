// トップの「これまでの歩み」に、この端末で印刷したまま記録していない陳情を出し、作成画面の「出したら記録する」へ戻れるようにする。
// 中身は作成画面（wizard.js の rememberPrinted）が localStorage の chinjo-printed に残した、議会名と画面へのリンクだけ（サーバーには送らない）。
(() => {
  const box = document.getElementById('reportLater');
  if (!box) return;
  const KEY = 'chinjo-printed';
  const DAY = 86400000;
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* 消せなくても支障はない */ } };
  // この端末で作ったもののうち、同じサイトの作成画面へのリンクで、90日以内のものだけ
  const ok = (x) => {
    if (!x || typeof x.link !== 'string' || !Array.isArray(x.councils) || !/^\d{4}-\d{2}-\d{2}$/.test(x.at || '')) return false;
    let u;
    try { u = new URL(x.link); } catch { return false; }
    return u.origin === location.origin && /^\/[a-z]+\/make$/.test(u.pathname) && Date.now() - Date.parse(`${x.at}T00:00:00Z`) < 90 * DAY;
  };
  const md = (at) => `${Number(at.slice(5, 7))}月${Number(at.slice(8, 10))}日`;
  const render = () => {
    const list = read().filter(ok);
    box.replaceChildren();
    box.hidden = !list.length;
    if (!list.length) return;
    const h = document.createElement('p');
    h.innerHTML = '<b>印刷した陳情を出しましたか？</b>出したら、ここから記録の画面に戻れます（この端末で印刷した分だけ出ています）。';
    const ul = document.createElement('ul');
    list.slice().reverse().forEach((x) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = x.link;
      a.textContent = `${x.councils.map(String).join('・')}あて（${md(x.at)}に印刷）の記録の画面を開く`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-small btn-ghost';
      del.textContent = '一覧から消す';
      del.addEventListener('click', () => { write(read().filter((y) => !(y && y.link === x.link))); render(); });
      li.append(a, ' ', del);
      ul.append(li);
    });
    box.append(h, ul);
  };
  render();
})();
