// Checks "project update" imports: run with  node tests/import.test.mjs
import assert from 'node:assert/strict';
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
const s = await import('../src/store.js');

const file1 = JSON.stringify({ projects: [{ id: 'demo-app', name: 'Demo App', kind: 'Android app', status: 'In progress',
  description: 'First version', locations: ['C:\Projects\demo', 'https://example.com'], builtWith: ['Kotlin'],
  notes: ['Started the project'], tasks: ['Add settings screen', { text: 'Write README', done: true }] }] });
console.log(s.importJson(file1));
const e = s.entry('imp-demo-app');
assert.equal(e.name, 'Demo App'); assert.equal(e.st, 'wip'); assert.equal(e.locs[1].type, 'Live site');
assert.ok(s.opt('kinds').includes('Android app'));
assert.equal(s.notesOf(e.id).length, 1); assert.equal(s.tasksOf(e.id).length, 2);

// Same file again: nothing duplicated.
console.log(s.importJson(file1));
assert.equal(s.notesOf(e.id).length, 1); assert.equal(s.tasksOf(e.id).length, 2);

// Partial update: only status changes, a note is added, a task is ticked; the rest is kept.
s.putEntry({ ...s.entry(e.id), desc: 'Edited in the app' });
console.log(s.importJson(JSON.stringify({ projects: [{ id: 'demo-app', status: 'Built', notes: ['Released v1'], tasks: [{ text: 'Add settings screen', done: true }] }] })));
const e2 = s.entry(e.id);
assert.equal(e2.st, 'built'); assert.equal(e2.desc, 'Edited in the app');
assert.equal(s.notesOf(e.id).length, 2); assert.ok(s.tasksOf(e.id).every((t) => t.done));

// A new status label is created on the fly; an entry removed in the app is not brought back.
s.deleteEntry(e.id);
console.log(s.importJson(JSON.stringify({ projects: [{ id: 'demo-app', name: 'Demo App' }, { id: 'other', name: 'Other', status: 'Needs updates' }] })));
assert.equal(s.entry(e.id), null);
assert.ok(s.opt('statuses').some((x) => x.l === 'Needs updates'));
console.log('All import checks passed');
