// 議員への手紙を、入力内容を送信せずブラウザ内だけで組み立てる。
(() => {
  const { BLANK_TEXT, copy, printTexts, DATE_BLANK } = window.Common;
  const SITE_URL = 'https://chinjo-action.vercel.app/letter';

  const { THEMES, LINKS, ASKS, PURPOSES } = window.LetterData;
  const form = document.getElementById('letterForm');
  form.addEventListener('submit', (e) => e.preventDefault());
  const themeSelect = document.getElementById('letterTheme');
  const issueBox = document.getElementById('letterIssues');
  const purposeBox = document.getElementById('letterPurposes');
  const output = document.getElementById('letterText');
  const params = new URLSearchParams(location.search);
  const requestedTheme = params.get('theme');
  const requestedAsks = new Set((params.get('asks') || '').split(',').map((v) => v.trim()).filter(Boolean));

  THEMES.forEach((theme) => {
    const option = document.createElement('option');
    option.value = theme.id;
    option.textContent = theme.name;
    themeSelect.append(option);
  });
  themeSelect.value = THEMES.some((theme) => theme.id === requestedTheme) ? requestedTheme : THEMES[0].id;

  function checks(items, name) {
    return items.map(([id, label]) => {
      const wrapper = document.createElement('label');
      wrapper.className = 'check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = name;
      input.value = id;
      input.dataset.label = label;
      wrapper.append(input, document.createTextNode(` ${label}`));
      return wrapper;
    });
  }

  function renderIssues() {
    const theme = currentTheme();
    issueBox.replaceChildren(...checks(theme.issues, 'issue'));
    issueBox.querySelectorAll('input').forEach((input) => {
      if (requestedAsks.has(input.value)) input.checked = true;
      input.addEventListener('change', update);
    });
    update();
  }

  purposeBox.replaceChildren(...checks(Object.entries(PURPOSES).map(([id, text]) => [id, text]), 'purpose'));
  themeSelect.addEventListener('change', renderIssues);
  form.querySelectorAll('input:not([type="checkbox"])').forEach((input) => input.addEventListener('input', update));
  purposeBox.querySelectorAll('input').forEach((input) => input.addEventListener('change', update));

  const currentTheme = () => THEMES.find((item) => item.id === themeSelect.value) || THEMES[0];
  const value = (name) => (new FormData(form).get(name) || '').toString().trim();
  const indent = (text) => `　${text.replace(/\n/g, '\n　')}`;

  // 日付は右寄せにしたいので全角の空白を前に置くが、枠の幅より長いと日付が割れる。枠の1行に入る字数から数える（最大24字）
  function datePad() {
    const box = getComputedStyle(output);
    const em = parseFloat(box.fontSize) || 16;
    const inner = output.clientWidth - (parseFloat(box.paddingLeft) || 0) - (parseFloat(box.paddingRight) || 0);
    const cols = inner > 0 ? Math.floor(inner / em) : 36;
    return '　'.repeat(Math.max(0, Math.min(24, cols - DATE_BLANK.length - 1)));
  }

  function buildLetter() {
    const theme = currentTheme();
    const selected = new Set(new FormData(form).getAll('issue'));
    const purposes = new FormData(form).getAll('purpose');
    const council = value('council');
    const member = value('member') || BLANK_TEXT;
    const name = value('name') || BLANK_TEXT;
    const contact = value('contact') || BLANK_TEXT;
    const lines = [
      `${datePad()}${DATE_BLANK}`,
      '',
      `${council ? `${council.replace(/議会$/, '')}議会　` : ''}${member}　先生`,
      '',
      '拝啓　日頃より地域のためにご尽力いただき、心より感謝申し上げます。',
      '',
      indent(theme.intro),
      '',
    ];
    const issueBodies = theme.issues.filter(([id]) => selected.has(id)).map(([, , body]) => body);
    if (issueBodies.length === 1) {
      lines.push(indent(`なかでも、${issueBodies[0]}を望んでいます。`), '');
    } else if (issueBodies.length) {
      lines.push(indent(issueBodies.map((body, i) => {
        const [head, tail] = LINKS[Math.min(i, LINKS.length - 1)];
        return `${head}${body}${tail}`;
      }).join('')), '');
    }
    const subject = issueBodies.length > 1 ? 'いずれも' : issueBodies.length ? 'これは' : 'この問題は';
    const request = [`${subject}、個別の事案への介入をお願いするものではなく、制度や運用の課題として、多くの方に関わる問題だと考えています。`];
    const asks = purposes.filter((id) => ASKS[id]).map((id) => ASKS[id]);
    if (asks.length) {
      const joined = asks.length === 1 ? asks[0] : `${asks.slice(0, -1).join('、')}、あるいは${asks[asks.length - 1]}`;
      request.push(`そこで、${joined}をご検討いただけないでしょうか。`);
    }
    if (purposes.includes('know')) {
      request.push(`${asks.length ? 'あわせて、' : ''}提出した陳情の背景として、こうした事情を知っておいていただければ幸いです。`);
    }
    lines.push(indent(request.join('')));
    lines.push('', '　ご多忙のところ恐縮ですが、何卒よろしくお願い申し上げます。', '', '敬具', '', `　　　　　　　　　　　　${name}`, `　　　　　　　　　　　　${contact}`);
    return lines.join('\n');
  }

  // ---- 下書きの自動保存（この端末のブラウザだけ。氏名・連絡先は残さない）----
  const DRAFT_KEY = 'chinjo-letter-draft-v1';
  const draftBox = document.getElementById('letterDraft');
  const toBox = document.getElementById('letterTo');
  const memberField = form.querySelector('input[name="member"]');
  const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || null; } catch { return null; } };
  const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* 保存できない端末では何もしない */ } };
  let saving = true; // 前回の続きを選ぶ前は、保存で前回の分を上書きしない
  function saveDraft() {
    if (!saving) return;
    const issues = form.querySelectorAll('input[name="issue"]:checked');
    const purposes = form.querySelectorAll('input[name="purpose"]:checked');
    const draft = {
      t: Date.now(), theme: themeSelect.value,
      issues: [...issues].map((i) => i.value), purposes: [...purposes].map((i) => i.value),
      council: value('council'), member: value('member'),
      memberUrl: memberField.dataset.url || '', memberX: memberField.dataset.x || '', memberLabel: memberField.dataset.label || '',
    };
    try {
      if (draft.issues.length || draft.purposes.length || draft.council || draft.member) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      else localStorage.removeItem(DRAFT_KEY);
    } catch { /* 保存できない端末では何もしない */ }
  }

  // ---- 選んだ宛先を、完成画面の「② 宛先を決める」に出す ----
  function renderTo() {
    if (!toBox) return;
    const council = value('council');
    const member = value('member');
    toBox.replaceChildren();
    if (!council && !member) { toBox.textContent = 'まだ決めていません。'; return; }
    const line = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = `宛先：${council ? `${council.replace(/議会$/, '')}議会　` : ''}${member ? `${member} 先生` : '（議員は未定）'}`;
    line.append(b);
    if (memberField.dataset.label) line.append(` （${memberField.dataset.label}）`);
    toBox.append(line);
    const links = document.createElement('p');
    const add = (href, text) => {
      const a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = text;
      links.append(links.childNodes.length ? ' ・ ' : '', a);
    };
    if (/^https:\/\//.test(memberField.dataset.url || '')) add(memberField.dataset.url, '議員の公式ページ（連絡先を確かめる）');
    if (memberField.dataset.x) add(`https://x.com/${encodeURIComponent(memberField.dataset.x)}`, 'Xを開く');
    if (links.childNodes.length) toBox.append(links);
  }

  function update() {
    output.value = buildLetter();
    renderTo();
    saveDraft();
  }

  // 前回の続き：選ぶまでは保存しない。何か入力し始めたら「最初から」とみなす
  function applyDraft(d) {
    if (THEMES.some((t) => t.id === d.theme)) themeSelect.value = d.theme;
    renderIssues();
    issueBox.querySelectorAll('input').forEach((i) => { i.checked = d.issues.includes(i.value); });
    purposeBox.querySelectorAll('input').forEach((i) => { i.checked = d.purposes.includes(i.value); });
    form.elements.council.value = d.council || '';
    memberField.value = d.member || '';
    memberField.dataset.url = d.memberUrl || '';
    memberField.dataset.x = d.memberX || '';
    memberField.dataset.label = d.memberLabel || '';
    update();
  }
  // 前回の続き：選ぶまでは保存しない。何か入力し始めたら「最初から」とみなす。
  // /letter?theme=… のように選んだ状態で開いたときは、前回の下書きを消さず、何か入力するまで保存もしない
  const deep = Boolean(requestedTheme || requestedAsks.size);
  const draft = readDraft();
  const usable = draft && Array.isArray(draft.issues) && Array.isArray(draft.purposes);
  if (draft) saving = false;
  const startSaving = () => { saving = true; if (draftBox) draftBox.hidden = true; };
  if (usable && !deep && draftBox) {
    const when = new Date(draft.t);
    const msg = document.getElementById('letterDraftMsg');
    msg.replaceChildren(Object.assign(document.createElement('b'), { textContent: `前回の続きがあります（${when.getMonth() + 1}月${when.getDate()}日に保存）。` }), ' 氏名・連絡先は保存していないので、入れ直してください。');
    draftBox.hidden = false;
    document.getElementById('letterDraftResume').addEventListener('click', () => { startSaving(); applyDraft(draft); themeSelect.focus(); });
    document.getElementById('letterDraftReset').addEventListener('click', () => {
      startSaving(); clearDraft();
      form.reset(); memberField.dataset.url = ''; memberField.dataset.x = ''; memberField.dataset.label = '';
      themeSelect.value = THEMES[0].id; renderIssues(); themeSelect.focus();
    });
  }
  ['input', 'change'].forEach((type) => form.addEventListener(type, (e) => { if (e.isTrusted) { if (window.Reach) window.Reach.step('letter', 'input'); if (!saving) { startSaving(); update(); } } }));
  // 手で書き換えたら、選んだ議員のリンクは外す（別の人の名前にリンクが残らないように）
  memberField.addEventListener('input', (e) => {
    if (e.isTrusted) { memberField.dataset.url = ''; memberField.dataset.x = ''; memberField.dataset.label = ''; update(); }
  });

  document.getElementById('letterCopy').addEventListener('click', () => { if (window.Reach) window.Reach.step('letter', 'copy'); copy(output.value); });
  document.getElementById('letterPrint').addEventListener('click', () => { if (window.Reach) window.Reach.step('letter', 'print'); printTexts([output.value]); });
  document.getElementById('letterMail').addEventListener('click', () => {
    if (window.Reach) window.Reach.step('letter', 'mail');
    location.href = `mailto:?subject=${encodeURIComponent('議員への手紙')}&body=${encodeURIComponent(output.value)}`;
  });
  document.getElementById('letterX').addEventListener('click', () => {
    if (window.Reach) window.Reach.step('letter', 'x');
    const theme = currentTheme();
    const labels = [...form.querySelectorAll('input[name="issue"]:checked')].map((input) => input.dataset.label).slice(0, 3);
    const short = labels.length ? labels.join('、') : '制度や運用の課題';
    const text = `地方議員の先生へ、${theme.name}について手紙を書きました。${short}。同じ思いの方は ${SITE_URL} から作れます。`;
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  renderIssues();
})();
