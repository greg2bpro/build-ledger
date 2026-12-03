// Checks duplicating an entry: run with  node tests/duplicate.test.mjs
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const db = await import('../src/store.js');

const a = db.putEntry({ name: 'Song Finder', kind: 'App', mw: 'Claude', st: 'wip', desc: 'notes', launch: 'run.bat', up: '2020-01-01', tools: [['Python', '']], locs: [{ type: 'Local folder', label: '', where: 'D://proj' }], archived: true });
const kid = db.putEntry({ name: 'Add-on', kind: 'App', parent: a.id });
db.addNote(a.id, 'a note');

const c = db.duplicateEntry(a.id);
assert.notEqual(c.id, a.id);
assert.equal(c.name, 'Song Finder (copy)');
for (const k of ['kind', 'mw', 'st', 'desc', 'launch', 'tools', 'locs']) assert.deepEqual(c[k], a[k], k);
assert.ok(!c.archived, 'copy is not archived');
assert.equal(c.up, db.today());
assert.ok(c.created >= a.updatedAt && c.updatedAt >= a.updatedAt);
assert.notEqual(c.locs, a.locs, 'copy does not share arrays with the original');
assert.equal(db.entries().filter((e) => e.parent === c.id).length, 0, 'add-ons are not copied');
assert.equal(db.notesOf(c.id).length, 0, 'notes are not copied');
assert.equal(db.entry(a.id).name, 'Song Finder', 'original untouched');
// Duplicating an add-on keeps its parent; a missing id does nothing.
assert.equal(db.duplicateEntry(kid.id).parent, a.id);
assert.equal(db.duplicateEntry('nope'), null);
console.log('All duplicate checks passed');
