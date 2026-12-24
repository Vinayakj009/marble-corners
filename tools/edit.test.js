import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blank, put, putWells, resize, problems, find } from '../src/edit.js';
import { validate } from '../src/sim.js';
import { solve } from '../src/solve.js';
import { format } from '../src/levels/format.js';
import { save, versionOf } from './levels-api.js';
const o = { dir: 'R', color: '', turn: 0 };
test('a new level is valid and winnable', () => { const l = blank('A'); assert.deepEqual(validate(l), []); assert.ok(solve(l).par > 0); });
test('pieces replace each other and turn on a second click', () => {
  const l = blank('A');
  for (const [tool, want] of [['stone', '#'], ['water', '~'], ['cock', '*'], ['corner', '0'], ['corner', '1'], ['corner', '2'], ['corner', '3'], ['corner', '0'], ['arrow', '>'], ['arrow', 'v']]) { put(l, 2, 2, tool, o); assert.equal(l.map[2][2], want); }
  put(l, 2, 2, 'ball', o); assert.equal(l.map[2][2], '.'); assert.equal(find(l, 2, 2).item.dir, 'R');
  put(l, 2, 2, 'ball', o); assert.equal(find(l, 2, 2).item.dir, 'D');
  put(l, 2, 2, 'goal', { ...o, turn: 4, color: 'rose' }); assert.deepEqual(find(l, 2, 2).item, { at: [2, 2], open: 'R', turn: 4, color: 'rose' });
  put(l, 2, 2, 'dye', o); assert.equal(find(l, 2, 2).list, 'dyes');
  put(l, 2, 2, 'erase', o); assert.equal(find(l, 2, 2), null); assert.equal(l.dyes, undefined);
  assert.deepEqual(l, blank('A'));
});
test('wells come and go in pairs', () => {
  const l = blank('A'); assert.equal(putWells(l, [1, 1], [1, 1]), false);
  putWells(l, [1, 1], [3, 3]); assert.deepEqual(validate(l), []); put(l, 3, 3, 'stone', o); assert.equal(l.wells, undefined);
});
test('resizing drops what falls off the board', () => {
  const l = blank('A'); resize(l, 5, 6); assert.equal(l.map.length, 6); assert.equal(l.map[0].length, 5); assert.equal(l.goals.length, 0);
  resize(l, 99, 1); assert.equal(l.map[0].length, 14); assert.equal(l.map.length, 4);
});
test('saving checks, backs up and refuses stale copies', () => {
  const root = mkdtempSync(join(tmpdir(), 'levels-')), file = join(root, 'src/levels/levels.json');
  mkdirSync(join(root, 'src/levels'), { recursive: true });
  const first = format([blank('A')]); writeFileSync(file, first);
  const [code, { version }] = save(root, { version: versionOf(first), levels: [blank('A'), blank('B')] });
  assert.equal(code, 200); assert.equal(JSON.parse(readFileSync(file)).length, 2); assert.equal(version, versionOf(readFileSync(file, 'utf8')));
  assert.equal(readFileSync(join(root, 'level-backups', readdirSync(join(root, 'level-backups'))[0]), 'utf8'), first);
  assert.equal(save(root, { version: versionOf(first), levels: [blank('C')] })[0], 409);
  assert.equal(save(root, { version, levels: [blank('A'), blank('A')] })[0], 422);
  assert.equal(problems([{ name: 'x' }]).length, 1);
});
test('goals can be set to sink', () => {
  const l = blank('A'), o = { dir: 'R', color: '', turn: 0, sinks: true };
  put(l, 2, 2, 'goal', o); assert.deepEqual(find(l, 2, 2).item, { at: [2, 2], open: 'R', sinks: true });
  put(l, 2, 2, 'goal', { ...o, sinks: false }); assert.deepEqual(find(l, 2, 2).item, { at: [2, 2], open: 'R' });
});
