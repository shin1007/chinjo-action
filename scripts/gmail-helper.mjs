import fs from 'node:fs';
import http from 'node:http';
import { exec } from 'node:child_process';
import path from 'node:path';

const ROOT = process.cwd();
const SECRETS = path.join(ROOT, '.secrets');
const CLIENT_SECRET_FILE = fs.readdirSync(SECRETS).find((f) => f.startsWith('client_secret_') && f.endsWith('.json'));
const TOKEN_PATH = path.join(SECRETS, 'gmail_token.json');
const SCOPES = ['https://www.googleapis.com/auth/gmail.modify'];

function loadClientConfig() {
  if (!CLIENT_SECRET_FILE) {
    throw new Error('client_secret_*.json not found in .secrets/');
  }
  const raw = JSON.parse(fs.readFileSync(path.join(SECRETS, CLIENT_SECRET_FILE), 'utf8'));
  return raw.installed || raw.web;
}

async function refreshTokenIfNeeded(token, client) {
  if (token.expiry_date && Date.now() < token.expiry_date - 60_000) {
    return token;
  }
  if (!token.refresh_token) {
    throw new Error('No refresh_token available. Run "node scripts/gmail-helper.mjs auth" again.');
  }
  const params = new URLSearchParams({
    client_id: client.client_id,
    client_secret: client.client_secret,
    refresh_token: token.refresh_token,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Token refresh failed: ${JSON.stringify(data)}`);
  }
  const updated = {
    ...token,
    access_token: data.access_token,
    expiry_date: Date.now() + (data.expires_in || 3600) * 1000,
  };
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(updated, null, 2));
  return updated;
}

async function getAccessToken() {
  const client = loadClientConfig();
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error('gmail_token.json not found. Run "node scripts/gmail-helper.mjs auth" first.');
  }
  let token = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
  token = await refreshTokenIfNeeded(token, client);
  return token.access_token;
}

async function gmailFetch(endpoint, options = {}) {
  const accessToken = await getAccessToken();
  const url = `https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(`Gmail API error (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function runAuth() {
  const client = loadClientConfig();
  const port = 3849;
  const redirectUri = `http://localhost:${port}/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', client.client_id);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', SCOPES.join(' '));
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, `http://localhost:${port}`);
      if (reqUrl.pathname === '/callback') {
        const authCode = reqUrl.searchParams.get('code');
        const err = reqUrl.searchParams.get('error');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        if (authCode) {
          res.end('<h1>認証が完了しました</h1><p>このタブを閉じてください。</p>');
          server.close();
          resolve(authCode);
        } else {
          res.end(`<h1>認証エラー</h1><p>${err}</p>`);
          server.close();
          reject(new Error(err || 'Auth failed'));
        }
      }
    });
    server.listen(port, () => {
      console.log('Opening browser for Gmail OAuth...');
      console.log(authUrl.toString());
      exec(`start "" "${authUrl.toString()}"`);
    });
  });

  const params = new URLSearchParams({
    code,
    client_id: client.client_id,
    client_secret: client.client_secret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Token exchange failed: ${JSON.stringify(data)}`);
  }
  const tokenData = {
    ...data,
    expiry_date: Date.now() + (data.expires_in || 3600) * 1000,
  };
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokenData, null, 2));
  console.log('Saved token to gmail_token.json');
}

function decodeBase64Url(str) {
  if (!str) return '';
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64').toString('utf8');
}

function extractBody(payload) {
  if (!payload) return '';
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (payload.parts) {
    const plain = payload.parts.find((p) => p.mimeType === 'text/plain');
    if (plain) return extractBody(plain);
    for (const p of payload.parts) {
      const b = extractBody(p);
      if (b) return b;
    }
  }
  return '';
}

function getHeader(headers, name) {
  const h = (headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

async function searchThreads(query, maxResults = 200) {
  const q = encodeURIComponent(query);
  let threads = [];
  let pageToken = '';
  while (threads.length < maxResults) {
    const batchSize = Math.min(100, maxResults - threads.length);
    const url = `threads?q=${q}&maxResults=${batchSize}${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const list = await gmailFetch(url);
    threads = threads.concat(list.threads || []);
    if (!list.nextPageToken) break;
    pageToken = list.nextPageToken;
  }
  const results = [];
  for (let i = 0; i < threads.length; i += 10) {
    const chunk = threads.slice(i, i + 10);
    const details = await Promise.all(
      chunk.map((t) =>
        gmailFetch(`threads/${t.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`).then((detail) => ({ t, detail }))
      )
    );
    for (const { t, detail } of details) {
      const msg = detail.messages?.[detail.messages.length - 1] || detail.messages?.[0];
      const headers = msg?.payload?.headers || [];
      results.push({
        threadId: t.id,
        subject: getHeader(headers, 'Subject'),
        from: getHeader(headers, 'From'),
        to: getHeader(headers, 'To'),
        date: getHeader(headers, 'Date'),
        snippet: msg?.snippet || t.snippet || '',
        labelIds: msg?.labelIds || [],
      });
    }
  }
  console.log(JSON.stringify(results, null, 2));
}

async function getThread(threadId) {
  const detail = await gmailFetch(`threads/${threadId}?format=full`);
  const messages = (detail.messages || []).map((m) => ({
    id: m.id,
    labelIds: m.labelIds,
    subject: getHeader(m.payload?.headers, 'Subject'),
    from: getHeader(m.payload?.headers, 'From'),
    to: getHeader(m.payload?.headers, 'To'),
    date: getHeader(m.payload?.headers, 'Date'),
    messageId: getHeader(m.payload?.headers, 'Message-ID'),
    body: extractBody(m.payload),
  }));
  console.log(JSON.stringify({ threadId, messages }, null, 2));
}

async function ensureLabels(names) {
  if (!names.length) return {};
  const list = await gmailFetch('labels');
  const map = {};
  for (const l of list.labels || []) {
    map[l.name] = l.id;
  }
  for (const name of names) {
    if (!map[name]) {
      const created = await gmailFetch('labels', {
        method: 'POST',
        body: JSON.stringify({
          name,
          labelListVisibility: 'labelShow',
          messageListVisibility: 'show',
        }),
      });
      map[name] = created.id;
    }
  }
  return map;
}

async function modifyLabels(threadId, addNamesStr, removeNamesStr) {
  const addNames = addNamesStr ? addNamesStr.split(',').filter(Boolean) : [];
  const removeNames = removeNamesStr ? removeNamesStr.split(',').filter(Boolean) : [];
  const labelMap = await ensureLabels([...addNames, ...removeNames]);
  const addLabelIds = addNames.map((n) => labelMap[n]);
  const removeLabelIds = removeNames.map((n) => labelMap[n]);
  await gmailFetch(`threads/${threadId}/modify`, {
    method: 'POST',
    body: JSON.stringify({ addLabelIds, removeLabelIds }),
  });
  console.log(JSON.stringify({ ok: true, threadId, added: addNames, removed: removeNames }));
}

async function replyThread(threadId, bodyText) {
  const detail = await gmailFetch(`threads/${threadId}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Reply-To&metadataHeaders=Message-ID`);
  const lastMsg = detail.messages?.[detail.messages.length - 1];
  const headers = lastMsg?.payload?.headers || [];
  const to = getHeader(headers, 'Reply-To') || getHeader(headers, 'From');
  let subject = getHeader(headers, 'Subject');
  if (!/^re:/i.test(subject)) subject = `Re: ${subject}`;
  const inReplyTo = getHeader(headers, 'Message-ID');

  const rawLines = [
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    `In-Reply-To: ${inReplyTo}`,
    `References: ${inReplyTo}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(bodyText, 'utf8').toString('base64'),
  ];
  const raw = Buffer.from(rawLines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await gmailFetch('messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw, threadId }),
  });
  console.log(JSON.stringify({ ok: true, sentId: res.id, to }));
}

const [, , cmd, ...args] = process.argv;
try {
  if (cmd === 'auth') await runAuth();
  else if (cmd === 'search') await searchThreads(args[0] || '', Number(args[1] || 50));
  else if (cmd === 'thread') await getThread(args[0]);
  else if (cmd === 'label') await modifyLabels(args[0], args[1] || '', args[2] || '');
  else if (cmd === 'reply') await replyThread(args[0], args[1]);
  else {
    console.error('Usage: node scripts/gmail-helper.mjs <auth|search|thread|label|reply> ...');
    process.exit(1);
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
