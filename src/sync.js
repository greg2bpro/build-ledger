// Keeps this device's copy and the Google Drive copy in step.
// Each sync: read the Drive file, merge it with the local copy, save the merged
// result locally, and write it back to Drive if Drive was missing anything.

import * as store from './store.js';
import * as drive from './drive.js';

let state = { phase: drive.wasConnected() ? 'signin' : 'off', msg: '' };
let running = false;
let again = false;
let timer = null;
const listeners = new Set();

export const getState = () => state;
export const onStatus = (fn) => listeners.add(fn);
function set(phase, msg = '') {
  state = { phase, msg };
  listeners.forEach((fn) => fn(state));
}

export async function syncNow() {
  if (!drive.hasToken()) {
    set(drive.wasConnected() ? 'signin' : 'off');
    return;
  }
  if (running) { again = true; return; }
  running = true;
  set('syncing');
  try {
    const revBefore = store.getRev();
    const remote = await drive.pull();
    const merged = remote ? store.merge(store.getDb(), remote) : store.getDb();
    store.replaceDb(merged);
    if (!remote || !store.sameData(store.getDb(), remote)) await drive.push(store.getDb());
    store.saveMeta({ lastSync: Date.now(), ...(store.getRev() === revBefore ? { dirty: false } : {}) });
    set('ok');
  } catch (e) {
    console.warn('Sync failed', e);
    if (e instanceof drive.AuthNeeded) set('signin');
    else if (!navigator.onLine) set('offline');
    else set('error', e.message || String(e));
  } finally {
    running = false;
    if (again) { again = false; syncNow(); }
  }
}

// Called from a click or tap, so Google's sign-in popup is allowed to open.
export async function connect() {
  try {
    set('syncing');
    await drive.signIn();
  } catch (e) {
    set(drive.wasConnected() ? 'signin' : 'off', e.message);
    return;
  }
  await syncNow();
}

export async function disconnect() {
  await drive.signOut();
  set('off');
}

export function start() {
  // A change on this device: send it to Drive a few seconds later (several quick edits become one upload).
  store.onChange((local) => {
    if (!local || !drive.hasToken()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, 3000);
  });
  const maybe = () => { if (drive.hasToken() && document.visibilityState === 'visible') syncNow(); };
  document.addEventListener('visibilitychange', maybe);
  window.addEventListener('focus', maybe);
  window.addEventListener('online', maybe);
  window.addEventListener('offline', () => { if (state.phase !== 'off') set('offline'); });
  setInterval(maybe, 90_000); // pick up changes made on the other device
}
