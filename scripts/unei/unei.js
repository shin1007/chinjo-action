// 運営が定期的に出す陳情・要望・政党への提言の道具（記録は site/data/unei.js。/unei に表示）
//
//   node scripts/unei/unei.js status            … 今日やること（チームみらいの週1・議会への3か月ごとの回）と遅れを出す
//   node scripts/unei/unei.js mirai --dry       … 次にチームみらいへ出す項目の文面だけを出す
//   node scripts/unei/unei.js mirai --trial     … ブラウザで文面を入れるところまで試す（送らない）
//   node scripts/unei/unei.js next              … 次回の予定を1〜2行で出す（月曜の知らせに使う）
//   node scripts/unei/unei.js mirai             … ブラウザを開いて、AIインタビューに出し（追加の質問はスキップ、公開せずに提出）、記録に足す
//   node scripts/unei/unei.js forms             … いまの回の対象（フォームの直リンク）と、作成画面の URL を出す
//   node scripts/unei/unei.js sync              … 受け付け方のDBから、住民以外もフォームで出せるとわかった議会・自治体を対象に足す（status・forms でも毎回自動で行う）
//   node scripts/unei/unei.js record <出した先> <項目id> [YYYY-MM-DD]   … 手で出したものを記録に足す（例：record 三鷹市議会 n_restore）
//   node scripts/unei/unei.js round-done [YYYY-MM-DD]                    … いまの回を「出した」にする
//   node scripts/unei/unei.js done [--since YYYY-MM-DD] [--json] … 済んだこと（出したもの・済んだ回・チームみらいの進み）を出す
//   node scripts/unei/unei.js ics               … リマインダー用のカレンダー（docs/提言/リマインダー.ics）を書き出す
//
// mirai は Playwright を使う。既定では C:/Users/shin1/.claude/tools/browser の Playwright を読む（PLAYWRIGHT_DIR で変えられる）。
// 記録を足したら、git でコミットして公開する（/unei と作成画面の札が変わる）。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { submitUrl, isSpecific } = require('../intake/intake-forms');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.join(ROOT, 'site/data/unei.js');
const THEMES = ['kodomo', 'nihonjin', 'shiho', 'dansei', 'kenko', 'sonota'];
const THEME_NAME = { kodomo: '子どもを守る', dansei: '男女平等', nihonjin: '日本人を守る', shiho: '司法への参加', kenko: '国民の健康', sonota: 'その他の陳情' };
const WEEK = '日月火水木金土';

const load = () => {
  const src = fs.readFileSync(DATA, 'utf8');
  const i = src.indexOf('window.UNEI = ');
  return { head: src.slice(0, i), data: JSON.parse(src.slice(i + 'window.UNEI = '.length).replace(/;\s*$/, '')) };
};
const save = ({ head, data }) => fs.writeFileSync(DATA, `${head}window.UNEI = ${JSON.stringify(data, null, 1)};\n`);

const asks = () => {
  const map = {};
  for (const t of THEMES) {
    for (const f of ['asks-national.js', 'asks-local.js']) {
      const ctx = { window: {} };
      vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'site/themes', t, f), 'utf8'), ctx);
      for (const a of ctx.window.ASKS || []) if (!map[a.id]) map[a.id] = { ...a, theme: t };
    }
  }
  return map;
};

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dateJa = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}年${m}月${d}日（${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`; };

// チームみらい：まだ出していない項目のうち先頭と、その予定日（最後に出した日の7日後）
const nextMirai = (data) => {
  const sent = data.sent.filter((r) => r.to === 'チームみらい' && r.ask);
  const done = new Set(sent.map((r) => r.ask));
  const id = data.mirai.order.find((x) => !done.has(x));
  const last = sent.map((r) => r.date).sort().pop();
  return { id, due: nextDue(last, data.mirai.start), left: data.mirai.order.length - done.size, paused: data.mirai.paused || null };
};
// 次の予定日：最後に出した日から4日以上あけた、start と同じ曜日（毎週木曜）。
// 数日遅れて出しても、次はいつもの曜日に戻る（遅れた分だけ予定がずれ続けない。2件をまとめて出すこともしない）
const weekday = (s) => new Date(`${s}T00:00:00Z`).getUTCDay();
function nextDue(last, start) {
  if (!last) return start;
  let d = addDays(last, 4);
  while (weekday(d) !== weekday(start)) d = addDays(d, 1);
  return d;
}
const currentRound = (data) => data.forms.rounds.find((r) => r.status !== 'done');

const miraiText = (a) => `${THEME_NAME[a.theme]}について、国への政策提言です（市民の陳情づくりを手伝う公開サイト「陳情アクション」の運営から、サイトに載せている国への陳情項目を週に1件ずつお送りしています）。今回は「${a.label}」です。\n求める内容：${a.text}\n理由：${a.reason}`;

function status() {
  sync(true);
  const { data } = load();
  const t = today();
  const m = nextMirai(data);
  const A = asks();
  console.log(`今日：${dateJa(t)}`);
  if (m.id && m.paused) console.log(`  保留　チームみらい：${dateJa(m.paused.since)}から止めています（${m.paused.reason}）。再開したら「${A[m.id] ? A[m.id].label : m.id}」から（残り${m.left}件）→ site/data/unei.js の mirai.paused を消す`);
  else if (m.id) console.log(`${m.due <= t ? '★ やる' : '  まだ'}　チームみらい：${dateJa(m.due)}${m.due < t ? '（遅れています）' : ''}　「${A[m.id] ? A[m.id].label : m.id}」（残り${m.left}件）→ node scripts/unei/unei.js mirai`);
  else console.log('  チームみらい：全部の項目を出し終えました');
  const r = currentRound(data);
  if (r) console.log(`${r.status === 'postponed' ? '  保留' : r.date <= t ? '★ やる' : '  まだ'}　議会・自治体（${THEME_NAME[r.theme]}）：${dateJa(r.date)}${r.status === 'tentative' ? '（仮の予定）' : r.status === 'postponed' ? '（延期中。調査を進めてから）' : ''}　→ node scripts/unei/unei.js forms`);
  const last = data.sent.map((x) => x.date).sort().pop();
  console.log(`  済んだこと：出したもの${data.sent.length}件${last ? `（最後は${dateJa(last)}）` : ''}　→ node scripts/unei/unei.js done`);
  return { miraiDue: !!m.id && !m.paused && m.due <= t, formsDue: r && r.status !== 'postponed' && r.date <= t };
}

// 受け付け方のDB（site/data/intake/*.jsonl）で、オンラインのフォームを住民以外も使える（審査・配付・受付）とわかったところを forms.targets に足す。
// すでにある対象は skip・handling を残し、フォームの URL・案内のページが空ならDBの値で埋める。要望で「住民だけ」（eligible: resident）のところは足さない。
const OK = ['accept', 'review', 'distribute'];
function sync(quiet) {
  const st = load();
  const T = st.data.forms.targets;
  const before = JSON.stringify(T);
  const added = [];
  for (const kind of ['chinjo', 'yobo']) {
    const rows = fs.readFileSync(path.join(ROOT, `site/data/intake/${kind}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    for (const r of rows) {
      const h = r.methods && r.methods.form && r.methods.form.nonresident;
      if (!OK.includes(h) || (kind === 'yobo' && r.eligible === 'resident')) continue;
      const t = T.find((x) => x.kind === kind && x.id === r.id);
      // フォームは、陳情・要望そのものを出せるもの（kind: submit）の先頭だけを使う。質問用のフォームには送らない
      const form = submitUrl(r);
      // 前に入れたフォームが、質問用だった・サイト共通の入口だったと分かったら、提出用のフォーム（なければ空。案内ページから進む）に入れ替える
      if (t && t.form && ((r.forms || []).some((x) => x.url === t.form && x.kind !== 'submit') || (!(r.forms || []).some((x) => x.url === t.form) && !isSpecific(t.form)))) t.form = form;
      if (t) { if (!t.form && form) t.form = form; if (!t.page && r.page_url) t.page = r.page_url; continue; }
      T.push({ kind, id: r.id, to: r.to, handling: h, page: r.page_url || '', form });
      added.push(`${r.to}（${kind === 'yobo' ? '要望' : '陳情'}）`);
    }
  }
  if (JSON.stringify(T) !== before) save(st);
  if (added.length) console.log(`フォームで出せる先を${added.length}件足しました：${added.join('、')}
（site/data/unei.js が変わったのでコミットしてください）
`);
  else if (!quiet) console.log('足す先はありませんでした。');
  return added;
}

function forms() {
  sync(true);
  const { data } = load();
  const r = currentRound(data);
  if (!r) return console.log('予定の回がありません。site/data/unei.js の forms.rounds に足してください。');
  const A = asks();
  console.log(`回：${dateJa(r.date)}　テーマ：${THEME_NAME[r.theme]}`);
  console.log(`陳情：${r.chinjo ? A[r.chinjo].label : '未定'}　要望：${r.yobo ? A[r.yobo].label : '未定'}`);
  console.log(`文面は https://chinjo-action.vercel.app/${r.theme}/make で、出し先を選び、その項目だけを選んで作る。\n`);
  const done = new Set(data.sent.filter((s) => s.date >= r.date).map((s) => s.to));
  for (const x of data.forms.targets.filter((y) => !y.skip)) {
    console.log(`${done.has(x.to) ? '[済]' : '[  ]'} ${x.to}（${x.kind === 'yobo' ? '要望' : '陳情'}）\n     ${x.form || '(フォームの URL は案内のページから)'}\n     案内：${x.page}`);
  }
  console.log('\n出したら：node scripts/unei/unei.js record <出した先> <項目id>　全部出したら：node scripts/unei/unei.js round-done');
}

function record(to, id, date = today()) {
  const st = load();
  const A = asks();
  if (!to || !id || !A[id]) throw new Error('使い方：record <出した先> <項目id> [YYYY-MM-DD]（項目id が見つかりません）');
  const t = st.data.forms.targets.find((x) => x.to === to);
  st.data.sent.push({ date, to, via: t ? `${t.kind === 'yobo' ? '要望' : '陳情'}（オンラインのフォーム）` : '', ask: id, theme: A[id].theme });
  save(st);
  console.log(`記録しました：${dateJa(date)} ${to}「${A[id].label}」`);
}

function roundDone(date = today()) {
  const st = load();
  const r = currentRound(st.data);
  if (!r) return console.log('予定の回がありません。');
  r.status = 'done';
  // 予定の日（r.date）は残し、出した日は doneDate に書く。遅れて出しても、次の回は予定の日から数える
  r.doneDate = date;
  // 次の回を仮に足す（予定の日の3か月後・次のテーマ。ただし出した日から1か月はあける）。陳情番号の1番を狙う時期は、確かめたら手で直す
  const themes = st.data.forms.themes;
  if (!currentRound(st.data)) {
    const d = new Date(`${r.date}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + st.data.forms.everyMonths);
    const min = new Date(`${addDays(date, 30)}T00:00:00Z`);
    if (d < min) d.setTime(min.getTime());
    st.data.forms.rounds.push({ date: d.toISOString().slice(0, 10), theme: themes[(themes.indexOf(r.theme) + 1) % themes.length], status: 'tentative' });
  }
  save(st);
  console.log(`回を「出した」にしました：${dateJa(date)}${date > r.date ? `（予定は${dateJa(r.date)}）` : ''}`);
}

function next() {
  const { data } = load();
  const A = asks();
  const m = nextMirai(data);
  if (m.id && m.paused) console.log(`チームみらいへの提言は止めています（${m.paused.reason}）。再開したら「${A[m.id].label}」の項目から提言します。`);
  else if (m.id) console.log(`次回のチームみらいへの提言は${dateJa(m.due)}です。「${A[m.id].label}」の項目を提言します。`);
  const r = currentRound(data);
  if (r) {
    const what = [r.chinjo && `陳情「${A[r.chinjo].label}」`, r.yobo && `要望「${A[r.yobo].label}」`].filter(Boolean).join('と');
    console.log(`次回の議会・自治体への提出は${dateJa(r.date)}${r.status === 'tentative' ? '（仮）' : ''}です。${what ? `${what}を出します。` : `${THEME_NAME[r.theme]}の項目を出します（項目は未定）。`}`);
  }
}

async function mirai(dry, trial) {
  const st = load();
  const m = nextMirai(st.data);
  if (!m.id) return console.log('全部の項目を出し終えました。');
  if (m.paused && !dry && !args.includes('--force')) return console.log(`チームみらいへの提言は${dateJa(m.paused.since)}から止めています（${m.paused.reason}）。再開したら site/data/unei.js の mirai.paused を消してください（止めたまま出すときは --force）。`);
  const a = asks()[m.id];
  const text = miraiText(a);
  console.log(`項目：${a.label}（${m.id}）　予定日：${dateJa(m.due)}\n---\n${text}\n---`);
  if (dry) return;

  const pwDir = process.env.PLAYWRIGHT_DIR || 'C:/Users/shin1/.claude/tools/browser';
  const { chromium } = require(require.resolve('playwright', { paths: [pwDir] }));
  const browser = await chromium.launch({ headless: !!process.env.HEADLESS });
  const page = await browser.newPage({ locale: 'ja-JP' });
  const btn = (name) => page.getByRole('button', { name });
  const visible = async (name) => btn(name).first().isVisible().catch(() => false);
  try {
    await page.goto(st.data.mirai.url);
    await btn(/テキストで答える/).click();
    await btn('インタビューを始める').click();
    const box = page.getByRole('textbox', { name: /メッセージを入力/ });
    await box.waitFor({ timeout: 30000 });
    // 最初の質問が出てから入れる（AI が書いている途中に送ると順番が崩れる。質問と一緒に「スキップする」が出る）
    await btn(/スキップする/).first().waitFor({ timeout: 90000 });
    await box.fill(text);
    // 入力の知らせが画面に届かず「送信」が押せないままのときは、1文字打って消す
    const send = btn('送信');
    if (!(await send.isEnabled().catch(() => false))) { await box.press('End'); await box.pressSequentially(' '); await box.press('Backspace'); }
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '送信' && !b.disabled), null, { timeout: 10000 });
    console.log('「送信」が押せる状態になりました。');
    if (trial) {
      // 試し：文面を入れたところで止める（送らない）。画面を残して確かめられるよう少し待つ
      await page.screenshot({ path: path.join(require('os').tmpdir(), 'unei-mirai-trial.png') });
      console.log(`試し：入力欄に文面を入れたところで止めました（送っていません）。画面：${path.join(require('os').tmpdir(), 'unei-mirai-trial.png')}`);
      await page.waitForTimeout(Number(process.env.TRIAL_WAIT || 15000));
      return;
    }
    await page.keyboard.press('Control+Enter');
    // 追加の質問はスキップし、「インタビューを終了する」が出たら押す。最後に「公開せずに提出」
    const end = Date.now() + 5 * 60e3;
    let submitted = false;
    while (Date.now() < end && !submitted) {
      await page.waitForTimeout(4000);
      if (await page.getByText('お話を受け取りました').isVisible().catch(() => false)) { submitted = true; break; }
      if (await visible('公開せずに提出') && await btn('公開せずに提出').isEnabled()) { await btn('公開せずに提出').click(); continue; }
      if (await visible('インタビューを終了する')) { await btn('インタビューを終了する').click(); continue; }
      if (await visible(/スキップする/) && await box.isEnabled().catch(() => false)) { await btn(/スキップする/).first().click(); await page.waitForTimeout(6000); }
    }
    if (!submitted) throw new Error('5分たっても提出が終わりませんでした。ブラウザの画面を確かめてください（記録には足していません）。');
    st.data.sent.push({ date: today(), to: 'チームみらい', via: '政策についてのご意見（AIインタビュー・非公開で提出）', ask: m.id, theme: a.theme });
    save(st);
    console.log(`提出して記録しました：${dateJa(today())}「${a.label}」。git でコミットして公開してください。`);
  } finally {
    await browser.close();
  }
}

// リマインダー：チームみらいは毎週（start の曜日）9時、議会・自治体の回はその日の9時。.ics をカレンダーに取り込む
function ics() {
  const { data } = load();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = (uid, date, summary, desc, rrule) => [
    'BEGIN:VEVENT', `UID:${uid}@chinjo-action`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Asia/Tokyo:${date.replace(/-/g, '')}T090000`, `DURATION:PT30M`,
    ...(rrule ? [rrule] : []), `SUMMARY:${summary}`, `DESCRIPTION:${desc.replace(/\n/g, '\\n')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${summary}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT',
  ];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//chinjo-action//unei//JA', 'BEGIN:VTIMEZONE', 'TZID:Asia/Tokyo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'END:STANDARD', 'END:VTIMEZONE'];
  if (!data.mirai.paused) lines.push(...ev('mirai-weekly', nextMirai(data).due, 'チームみらいへ今週の提言', 'node scripts/unei/unei.js mirai\n予定は https://chinjo-action.vercel.app/unei', `RRULE:FREQ=WEEKLY;BYDAY=${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${data.mirai.start}T00:00:00Z`).getUTCDay()]}`));
  for (const r of data.forms.rounds.filter((x) => x.status !== 'done')) {
    lines.push(...ev(`forms-${r.date}`, r.date, `議会・自治体へ陳情・要望（${THEME_NAME[r.theme]}）`, `node scripts/unei/unei.js forms${r.status === 'tentative' ? '\n仮の予定。陳情番号の振り直しの時期を確かめてから決める' : ''}`));
  }
  lines.push('END:VCALENDAR');
  const out = path.join(ROOT, 'docs/提言/リマインダー.ics');
  fs.writeFileSync(out, `${lines.join('\r\n')}\r\n`);
  console.log(`書き出しました：${out}`);
}

// 済んだこと：sent（出したもの）と、done の回、チームみらいの進み。--since で日を絞り、--json で機械向けに出す
function doneList(since = '') {
  const { data } = load();
  const A = asks();
  const label = (id) => (A[id] ? A[id].label : id);
  const sent = data.sent.filter((r) => r.date >= since).sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, to: r.to, via: r.via || '', what: r.ask ? label(r.ask) : r.title || '' }));
  const rounds = data.forms.rounds.filter((r) => r.status === 'done' && r.date >= since).map((r) => ({ date: r.date, theme: THEME_NAME[r.theme] }));
  const m = nextMirai(data);
  return { sent, rounds, mirai: { done: data.mirai.order.length - m.left, of: data.mirai.order.length, paused: m.paused, next: m.id ? { what: label(m.id), due: m.due } : null } };
}
function done() {
  const i = args.indexOf('--since');
  const r = doneList(i >= 0 ? args[i + 1] : '');
  if (args.includes('--json')) { console.log(JSON.stringify(r, null, 1)); return; }
  console.log(`出したもの（${r.sent.length}件）`);
  for (const x of r.sent) console.log(`  ${dateJa(x.date)}　${x.to}　${x.what}`);
  console.log(`議会・自治体の回で済んだもの：${r.rounds.length ? r.rounds.map((x) => `${dateJa(x.date)}（${x.theme}）`).join('、') : 'まだない'}`);
  console.log(`チームみらい：${r.mirai.done}／${r.mirai.of}件${r.mirai.paused && r.mirai.next ? `。${dateJa(r.mirai.paused.since)}から止めています。再開したら「${r.mirai.next.what}」` : r.mirai.next ? `。次は${dateJa(r.mirai.next.due)}「${r.mirai.next.what}」` : '。全部出した'}`);
}

const [cmd, ...args] = process.argv.slice(2);
const run = {
  status, forms, ics, done, sync: () => sync(false),
  mirai: () => mirai(args.includes('--dry'), args.includes('--trial')),
  next,
  record: () => record(...args),
  'round-done': () => roundDone(...args),
}[cmd];
if (require.main !== module) {
  // テストなどから読むときは何もしない
} else if (!run) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//   node')).map((l) => l.slice(5)).join('\n'));
} else {
  Promise.resolve(run()).catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { doneList, sync, nextDue, nextMirai, miraiText, dateJa, addDays };
