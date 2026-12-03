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
// Copies one entry (not its add-ons, notes or tasks) as "<name> (copy)": new id, fresh timestamps, never archived.
export function duplicateEntry(id) {
  const e = entry(id);
  if (!e) return null;
  const { id: _id, created: _c, updatedAt: _u, archived: _a, ...rest } = structuredClone(e);
  return putEntry({ ...rest, name: `${e.name} (copy)`, up: today() });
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
// Renames a kind or made-with option: the list, and every entry that uses it, in one go.
export function renameOption(listKey, field, from, to) {
  const t = stamp();
  db.opts[listKey] = { v: opt(listKey).map((x) => (x === from ? to : x)), updatedAt: t };
  if (listKey === 'kinds') db.opts.appKinds = { v: opt('appKinds').map((x) => (x === from ? to : x)), updatedAt: t };
  let n = 0;
  for (const e of entries()) if (e[field] === from) { db.entries[e.id] = { ...e, [field]: to, updatedAt: stamp() }; n++; }
  changed();
  return n;
}
export function setOpt(k, v) {
  db.opts[k] = { v, updatedAt: stamp() };
  changed();
}

// ---------- backup ----------
export const exportJson = () => JSON.stringify(db, null, 2);
// Accepts either a full backup (merged in) or a "project update" file (see ADDING_PROJECTS.md).
// Returns a short summary of what changed.
export function importJson(text) {
  let incoming;
  try { incoming = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (incoming && Array.isArray(incoming.projects)) return applyProjectUpdates(incoming.projects);
  if (!incoming || typeof incoming !== 'object' || !incoming.entries) throw new Error('This file does not look like a Build Ledger backup or project update.');
  db = merge(db, incoming);
  changed();
  return 'Backup merged in.';
}

// Small stable hash, so the same note or task imported twice gets the same id (no duplicates).
function shortHash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
const slugId = (s) => {
  const id = String(s || '').trim();
  return id.startsWith('imp-') ? id : 'imp-' + id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
};

function applyProjectUpdates(projects) {
  let added = 0, updated = 0, notes = 0, tasks = 0;
  const skipped = [], missing = [];
  const ensureInList = (key, value) => {
    if (value && !opt(key).some((x) => x.toLowerCase() === value.toLowerCase())) db.opts[key] = { v: [...opt(key), value], updatedAt: stamp() };
    return value ? opt(key).find((x) => x.toLowerCase() === value.toLowerCase()) : value;
  };
  const statusKey = (s) => {
    if (!s) return s;
    const list = opt('statuses');
    const hit = list.find((x) => x.k.toLowerCase() === s.toLowerCase() || x.l.toLowerCase() === s.toLowerCase());
    if (hit) return hit.k;
    const k = 's-' + shortHash(s);
    db.opts.statuses = { v: [...list, { k, l: s, c: '#7a5fb0' }], updatedAt: stamp() };
    return k;
  };
  for (const p of projects) {
    if (!p || !(p.id || p.name)) continue;
    const id = slugId(p.id || p.name);
    if (db.entries[id] && db.entries[id].deleted) { skipped.push(p.name || p.id); continue; }
    const old = entry(id);
    const patch = {};
    if (p.name != null) patch.name = String(p.name);
    if (p.kind != null) patch.kind = ensureInList('kinds', String(p.kind));
    if (p.madeWith != null) patch.mw = ensureInList('madeWith', String(p.madeWith));
    if (p.status != null) patch.st = statusKey(String(p.status));
    if (p.description != null) patch.desc = String(p.description);
    if (p.launch != null) patch.launch = String(p.launch);
    if (p.updated != null) patch.up = String(p.updated);
    if (p.archived !== undefined) patch.archived = !!p.archived;
    if (p.parent !== undefined) patch.parent = p.parent ? slugId(p.parent) : '';
    if (Array.isArray(p.builtWith)) patch.tools = p.builtWith.map((t) => (Array.isArray(t) ? [String(t[0]), String(t[1] || '')] : [String(t), '']));
    if (Array.isArray(p.locations)) {
      patch.locs = p.locations.map((l) => (typeof l === 'string'
        ? { type: /^https?:/i.test(l) ? 'Live site' : 'Local folder', label: '', where: l }
        : { type: l.type || 'Local folder', label: l.label || '', where: l.where || '' })).filter((l) => l.where);
    }
    const pNotes = Array.isArray(p.notes) ? p.notes : [];
    const pTasks = Array.isArray(p.tasks) ? p.tasks : [];
    if (!old && !patch.name) { missing.push(p.id); continue; }
    if (Object.keys(patch).length || pNotes.length || pTasks.length) {
      if (!patch.up && !(old && old.up === today())) patch.up = today();
    }
    if (!old) {
      const t = stamp();
      db.entries[id] = { id, kind: 'App', mw: 'Claude', st: 'idea', desc: '', locs: [], launch: '', tools: [], parent: '', up: today(), ...patch, created: t, updatedAt: t };
      added++;
    } else if (Object.keys(patch).some((k) => JSON.stringify(patch[k]) !== JSON.stringify(old[k]))) {
      db.entries[id] = { ...old, ...patch, updatedAt: stamp() };
      updated++;
    }
    for (const n of pNotes) {
      const textN = typeof n === 'string' ? n : n.text;
      const d = (typeof n === 'object' && n.date) || today();
      if (!textN) continue;
      const nid = `${id}-note-${shortHash(d + '|' + textN)}`;
      if (db.notes[nid]) continue; // already imported (or deleted on purpose)
      const t = stamp();
      db.notes[nid] = { id: nid, entry: id, d, t: String(textN), created: t, updatedAt: t };
      notes++;
    }
    for (const k of pTasks) {
      const textT = typeof k === 'string' ? k : k.text;
      if (!textT) continue;
      const tid = `${id}-task-${shortHash(textT.trim().toLowerCase())}`;
      const done = typeof k === 'object' && typeof k.done === 'boolean' ? k.done : undefined;
      const cur = db.tasks[tid];
      if (cur && cur.deleted) continue;
      if (cur) {
        if (done !== undefined && cur.done !== done) { db.tasks[tid] = { ...cur, done, updatedAt: stamp() }; tasks++; }
        continue;
      }
      const list = tasksOf(id);
      db.tasks[tid] = { id: tid, entry: id, t: String(textT), done: !!done, order: list.length ? list[list.length - 1].order + 1 : 1, updatedAt: stamp() };
      tasks++;
    }
  }
  changed();
  const parts = [];
  if (added) parts.push(`${added} project${added > 1 ? 's' : ''} added`);
  if (updated) parts.push(`${updated} updated`);
  if (notes) parts.push(`${notes} note${notes > 1 ? 's' : ''}`);
  if (tasks) parts.push(`${tasks} task change${tasks > 1 ? 's' : ''}`);
  if (skipped.length) parts.push(`skipped (removed earlier): ${skipped.join(', ')}`);
  if (missing.length) parts.push(`not found (add a name to create them): ${missing.join(', ')}`);
  return parts.length ? parts.join(', ') + '.' : 'Nothing new in that file.';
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
