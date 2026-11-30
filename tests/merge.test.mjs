// Checks the merge rules: run with  node tests/merge.test.mjs
import assert from 'node:assert/strict';
import { merge, sameData } from '../src/store.js';

const base = { entries: { a: { id: 'a', name: 'App A', updatedAt: 100 } }, notes: {}, tasks: {}, opts: {} };
// PC renames A; phone adds a note to A and a new entry B.
const pc = structuredClone(base); pc.entries.a = { id: 'a', name: 'App A renamed', updatedAt: 200 };
const phone = structuredClone(base);
phone.notes.n1 = { id: 'n1', entry: 'a', t: 'from phone', d: '2026-11-30', updatedAt: 150 };
phone.entries.b = { id: 'b', name: 'App B', updatedAt: 160 };

const m1 = merge(pc, phone), m2 = merge(phone, pc);
assert.equal(m1.entries.a.name, 'App A renamed');
assert.equal(m1.notes.n1.t, 'from phone');
assert.equal(m1.entries.b.name, 'App B');
assert.ok(sameData(m1, m2), 'merge gives the same result whichever device goes first');

// A deletion on one device beats an older edit on the other.
const del = structuredClone(m1); del.entries.b = { id: 'b', deleted: true, updatedAt: 300 };
const edit = structuredClone(m1); edit.entries.b = { ...edit.entries.b, name: 'B edited', updatedAt: 250 };
assert.equal(merge(del, edit).entries.b.deleted, true);

// Filter options: newest list wins.
const o1 = structuredClone(m1); o1.opts.kinds = { v: ['App', 'Video'], updatedAt: 500 };
assert.deepEqual(merge(o1, m1).opts.kinds.v, ['App', 'Video']);
assert.ok(!sameData(o1, m1));
console.log('All merge checks passed');
