// Local data store plus merge logic.
//
// Everything is kept as small records, each with an id and an `updatedAt` time.
// Entries, notes and tasks are separate records, so a note added on the phone and
// a name changed on the PC never overwrite each other. When two devices change the
// same record, the newer change wins. Deleting a record leaves a small "deleted"
// marker (a tombstone) so the deletion also reaches the other devices.

const KEY = 'build-ledger-data-v1';
const META_KEY = 'build-ledger-meta-v1';

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function uid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// A clock that never goes backwards on this device, even if two edits land in the same millisecond.
let lastStamp = 0;
function stamp() {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

export const DEFAULT_OPTS = {
  statuses: [
    { k: 'built', l: 'Built', c: '#2f6f5e' },
    { k: 'wip', l: 'In progress', c: '#3b5fa8' },
    { k: 'idea', l: 'Ideas', c: '#a8651b' },
  ],
  kinds: ['App', 'Web app', 'Website', 'WordPress theme', 'WordPress plugin', 'Script', 'Design', 'Video', 'Other'],
  appKinds: ['App', 'Web app', 'Script'],
  madeWith: ['Claude', 'Other AI', 'Hand-coded', 'No-code builder', 'Mixed'],
  locTypes: ['Local folder', 'Live site', 'Code repo', 'Cloud storage', 'Hosting or admin'],
};

function emptyDb() {
  const opts = {};
  for (const k of Object.keys(DEFAULT_OPTS)) opts[k] = { v: structuredClone(DEFAULT_OPTS[k]), updatedAt: 0 };
  return { schema: 1, entries: {}, notes: {}, tasks: {}, opts };
}

function normalize(db) {
  const base = emptyDb();
  if (!db || typeof db !== 'object') return base;
  const out = { schema: 1, entries: { ...(db.entries || {}) }, notes: { ...(db.notes || {}) }, tasks: { ...(db.tasks || {}) }, opts: { ...base.opts } };
  for (const k of Object.keys(base.opts)) if (db.opts && db.opts[k] && Array.isArray(db.opts[k].v)) out.opts[k] = db.opts[k];
  return out;
}

const pickNewer = (a, b) => {
  if (!a) return b;
  if (!b) return a;
  if ((a.updatedAt || 0) !== (b.updatedAt || 0)) return (a.updatedAt || 0) > (b.updatedAt || 0) ? a : b;
  // Same time on both: pick one the same way on every device so they agree.
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
};

export function merge(a, b) {
  a = normalize(a); b = normalize(b);
  const out = emptyDb();
  for (const col of ['entries', 'notes', 'tasks']) {
    const ids = new Set([...Object.keys(a[col]), ...Object.keys(b[col])]);
    for (const id of ids) out[col][id] = pickNewer(a[col][id], b[col][id]);
  }
  for (const k of Object.keys(out.opts)) out.opts[k] = pickNewer(a.opts[k], b.opts[k]);
  return out;
}

// ---------- the live copy on this device ----------
let db = load();
let meta = loadMeta();
const listeners = new Set();

function load() {
  try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch { return emptyDb(); }
}
function loadMeta() {
  try { return { dirty: false, lastSync: 0, ...(JSON.parse(localStorage.getItem(META_KEY)) || {}) }; } catch { return { dirty: false, lastSync: 0 }; }
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.error('Could not save locally', e); }
}
export function saveMeta(patch) {
  meta = { ...meta, ...patch };
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* ignore */ }
}
export const getMeta = () => meta;
export const getDb = () => db;
export const onChange = (fn) => listeners.add(fn);

let rev = 0;
export const getRev = () => rev;

// True when both copies hold the same version of every record.
export function sameData(a, b) {
  a = normalize(a); b = normalize(b);
  for (const col of ['entries', 'notes', 'tasks']) {
    const ka = Object.keys(a[col]), kb = Object.keys(b[col]);
    if (ka.length !== kb.length) return false;
    for (const id of ka) {
      if (!b[col][id] || JSON.stringify(a[col][id]) !== JSON.stringify(b[col][id])) return false;
    }
  }
  return Object.keys(a.opts).every((k) => JSON.stringify(a.opts[k]) === JSON.stringify(b.opts[k]));
}

function changed(local = true) {
  persist();
  if (local) { rev++; saveMeta({ dirty: true }); }
  listeners.forEach((fn) => fn(local));
}

// Replace local data with a merged copy (used by sync). Returns true if anything changed.
export function replaceDb(next) {
  const before = JSON.stringify(db);
  db = normalize(next);
  if (JSON.stringify(db) === before) return false;
  changed(false);
  return true;
}

// ---------- reading ----------
const live = (col) => Object.values(db[col]).filter((r) => !r.deleted);
export const entries = () => live('entries');
export const entry = (id) => (db.entries[id] && !db.entries[id].deleted ? db.entries[id] : null);
export const notesOf = (id) => live('notes').filter((n) => n.entry === id)
  .sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : (y.created || 0) - (x.created || 0)));
export const tasksOf = (id) => live('tasks').filter((t) => t.entry === id).sort((x, y) => x.order - y.order);
export const opt = (k) => db.opts[k].v;

// ---------- writing ----------
export function putEntry(e) {
  const rec = { ...e, updatedAt: stamp() };
  if (!rec.id) { rec.id = uid(); rec.created = rec.updatedAt; }
  db.entries[rec.id] = rec;
  changed();
  return rec;
}
export function touchEntry(id, patch) {
  const e = entry(id);
  if (e) putEntry({ ...e, ...patch });
}
export function deleteEntry(id) {
  const gone = [id, ...entries().filter((e) => e.parent === id).map((e) => e.id)];
  const t = stamp();
  for (const g of gone) {
    db.entries[g] = { id: g, deleted: true, updatedAt: t };
    for (const n of live('notes')) if (n.entry === g) db.notes[n.id] = { id: n.id, deleted: true, updatedAt: t };
    for (const k of live('tasks')) if (k.entry === g) db.tasks[k.id] = { id: k.id, deleted: true, updatedAt: t };
  }
  changed();
}
export function addNote(entryId, text) {
  const t = stamp();
  const id = uid();
  db.notes[id] = { id, entry: entryId, d: today(), t: text, created: t, updatedAt: t };
  changed();
}
export function deleteNote(id) {
  db.notes[id] = { id, deleted: true, updatedAt: stamp() };
  changed();
}
export function addTask(entryId, text) {
  const list = tasksOf(entryId);
  const id = uid();
  db.tasks[id] = { id, entry: entryId, t: text, done: false, order: list.length ? list[list.length - 1].order + 1 : 1, updatedAt: stamp() };
  changed();
}
export function updateTask(id, patch) {
  db.tasks[id] = { ...db.tasks[id], ...patch, updatedAt: stamp() };
  changed();
}
export function deleteTask(id) {
  db.tasks[id] = { id, deleted: true, updatedAt: stamp() };
  changed();
}
export function moveTask(entryId, index, dir) {
  const list = tasksOf(entryId);
  const j = index + dir;
  if (j < 0 || j >= list.length) return;
  const a = list[index], b = list[j];
  const t = stamp();
  db.tasks[a.id] = { ...a, order: b.order, updatedAt: t };
  db.tasks[b.id] = { ...b, order: a.order, updatedAt: t };
  changed();
}
export function setOpt(k, v) {
  db.opts[k] = { v, updatedAt: stamp() };
  changed();
}

// ---------- backup ----------
export const exportJson = () => JSON.stringify(db, null, 2);
export function importJson(text) {
  const incoming = JSON.parse(text);
  if (!incoming || typeof incoming !== 'object' || !incoming.entries) throw new Error('This file does not look like a Build Ledger backup.');
  db = merge(db, incoming);
  changed();
}

export function loadExamples() {
  const mk = (o) => putEntry({ kind: 'App', mw: 'Claude', st: 'idea', desc: '', locs: [], launch: '', up: today(), tools: [], parent: '', ...o });
  const a = mk({ name: 'Recipe Scaler', st: 'built', desc: 'Scales ingredient lists to any serving size and converts units.', locs: [{ type: 'Local folder', label: '', where: 'C:\\Projects\\recipe-scaler' }, { type: 'Code repo', label: 'GitHub', where: 'https://github.com/you/recipe-scaler' }], launch: 'npm start', tools: [['Claude Code', 'built the whole app'], ['React 18', ''], ['Vite', '']] });
  mk({ name: 'Unit Converter add-on', kind: 'Script', st: 'built', parent: a.id, desc: 'Metric and imperial conversion used by the scaler.', tools: [['TypeScript', '']] });
  const g = mk({ name: 'Garden Planner', kind: 'Web app', st: 'wip', desc: 'Plots beds and tracks planting dates against frost dates.', locs: [{ type: 'Live site', label: 'Claude artifact', where: 'https://claude.ai/artifact/example' }], tools: [['Claude artifact', 'first prototype'], ['Canvas API', '']] });
  addTask(g.id, 'Move the prototype into a local folder');
  addTask(g.id, 'Add zone lookup by postcode');
  addNote(g.id, 'Bed layout drag works. Next: save plans to a file.');
  mk({ name: 'Harbor Bakery Theme', kind: 'WordPress theme', mw: 'Mixed', st: 'built', desc: "Custom theme for the bakery's ordering site.", locs: [{ type: 'Live site', label: 'SiteGround', where: 'https://harborbakery.example' }], tools: [['WordPress 6.7', ''], ['PHP 8.2', '']] });
}
