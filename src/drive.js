// Google sign-in and Google Drive saving.
//
// Uses Google Identity Services (the "token" flow) with the drive.file scope only,
// which means this app can see and change ONLY the files it created itself,
// never anything else in your Drive.

import { isAllowed } from './owner.js';

export const CLIENT_ID = '727058117965-flcni0n0pc9b1ou1hr96q48plplcjn89.apps.googleusercontent.com';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCOPE = `openid email ${DRIVE_SCOPE}`;
const OWNER_KEY = 'build-ledger-owner-ok-v1';
const FOLDER_NAME = 'Build Ledger';
const FILE_NAME = 'build-ledger-data.json';
const IDS_KEY = 'build-ledger-drive-v1';

export class AuthNeeded extends Error {}
export class NotAllowed extends Error {}

// True once the owner's Google account has signed in on this device.
export const isOwnerDevice = () => { try { return localStorage.getItem(OWNER_KEY) === '1'; } catch { return false; } };

let token = null;
let tokenExpires = 0;
let tokenClient = null;
let gisPromise = null;

function ids() {
  try { return JSON.parse(localStorage.getItem(IDS_KEY)) || {}; } catch { return {}; }
}
function saveIds(patch) {
  localStorage.setItem(IDS_KEY, JSON.stringify({ ...ids(), ...patch }));
}

export const wasConnected = () => !!ids().connected;
export const hasToken = () => !!token && Date.now() < tokenExpires - 60_000;

function loadGis() {
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    if (window.google && google.accounts && google.accounts.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error('Could not reach Google. Check your internet connection.')); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

// Opens Google's sign-in popup if needed. Must be called from a click or tap,
// otherwise the browser may block the popup.
export async function signIn() {
  await loadGis();
  return new Promise((resolve, reject) => {
    if (!tokenClient) {
      tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: () => {} });
    }
    tokenClient.callback = async (resp) => {
      if (resp.error) return reject(new Error(resp.error_description || resp.error));
      if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) {
        return reject(new Error('Google Drive access was not allowed. Tick the Drive box when signing in.'));
      }
      // Check which Google account this is before using it.
      let email = '';
      try {
        const r = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${resp.access_token}` } });
        email = r.ok ? (await r.json()).email || '' : '';
      } catch { /* handled below */ }
      if (!email || !(await isAllowed(email))) {
        try { google.accounts.oauth2.revoke(resp.access_token, () => {}); } catch { /* ignore */ }
        return reject(new NotAllowed(email ? 'This app is private. That Google account is not allowed.' : 'Could not check which Google account signed in. Try again.'));
      }
      token = resp.access_token;
      tokenExpires = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
      saveIds({ connected: true });
      try { localStorage.setItem(OWNER_KEY, '1'); } catch { /* ignore */ }
      resolve();
    };
    tokenClient.error_callback = (err) => reject(new Error(err && err.type === 'popup_closed' ? 'Sign-in window was closed.' : 'Sign-in did not finish.'));
    tokenClient.requestAccessToken({ prompt: wasConnected() ? '' : 'consent' });
  });
}

export async function signOut() {
  if (token && window.google) {
    try { google.accounts.oauth2.revoke(token, () => {}); } catch { /* ignore */ }
  }
  token = null;
  tokenExpires = 0;
  localStorage.removeItem(IDS_KEY);
}

async function api(url, opts = {}) {
  if (!hasToken()) throw new AuthNeeded('Sign in again to sync.');
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (res.status === 401) { token = null; throw new AuthNeeded('Sign in again to sync.'); }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Google Drive error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

const q = (s) => encodeURIComponent(s);

async function findOne(query) {
  const res = await api(`https://www.googleapis.com/drive/v3/files?q=${q(query)}&spaces=drive&orderBy=modifiedTime desc&fields=files(id,name)`);
  const json = await res.json();
  return json.files && json.files[0] ? json.files[0].id : null;
}

async function ensureFolder() {
  const known = ids().folderId;
  if (known) {
    const r = await api(`https://www.googleapis.com/drive/v3/files/${known}?fields=id,trashed`);
    if (r && !(await r.json()).trashed) return known;
  }
  let id = await findOne(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  if (!id) {
    const r = await api('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
    });
    id = (await r.json()).id;
  }
  saveIds({ folderId: id });
  return id;
}

async function findFile() {
  const known = ids().fileId;
  if (known) {
    const r = await api(`https://www.googleapis.com/drive/v3/files/${known}?fields=id,trashed`);
    if (r && !(await r.json()).trashed) return known;
  }
  const id = await findOne(`name='${FILE_NAME}' and trashed=false`);
  saveIds({ fileId: id });
  return id;
}

// Returns the data saved in Drive, or null if there is no file yet.
export async function pull() {
  const id = await findFile();
  if (!id) return null;
  const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
  if (!r) return null;
  const text = await r.text();
  try { return JSON.parse(text); } catch { throw new Error('The Drive file is not readable. A backup export is recommended.'); }
}

export async function push(data) {
  const body = JSON.stringify(data);
  let id = ids().fileId;
  if (id) {
    const r = await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (r) return;
  }
  const folder = await ensureFolder();
  const boundary = 'bl' + Math.random().toString(36).slice(2);
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: FILE_NAME, parents: [folder], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: multipart,
  });
  id = (await r.json()).id;
  saveIds({ fileId: id });
}
