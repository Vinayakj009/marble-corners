import test from 'node:test';
import assert from 'node:assert/strict';
import { Save, dayNumber, AWARDS } from '../src/save.js';
import { ITEMS } from '../src/items.js';
const store = (init = {}) => { const m = { ...init }; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
test('stars add up over tries, and only new ones pay', () => {
  const s = new Save(store()), a = s.win('A', 1), b = s.win('A', 5), c = s.win('A', 3);
  assert.deepEqual([a.coins, b.coins, c.coins], [20, 13, 13]); assert.ok(c.perfect); assert.equal(s.stars, 3); assert.equal(s.d.coins, 46);
  assert.equal(s.win('A', 7).perfect, false);
});
test('levels finished before stars existed keep a star, and progress survives a reload', () => {
  const m = store({ 'emberway.done': '["A","B"]' }), s = new Save(m); assert.equal(s.stars, 2); s.pay(5); s.write(); assert.equal(new Save(m).d.coins, 5); assert.equal(new Save(m).stars, 2);
  assert.equal(new Save(store({ 'emberway.save': '{broken' })).stars, 0);
});
test('looks are bought with coins or unlocked with stars, never both ways', () => {
  const s = new Save(store()); assert.equal(s.buy('ball', 'dots'), false); s.pay(100); assert.ok(s.buy('ball', 'dots')); assert.equal(s.d.coins, 40); assert.equal(s.buy('ball', 'dots'), false); assert.equal(s.buy('ball', 'stripe'), false);
  assert.equal(s.wear('ball', 'stripe'), false); s.win('A', 7); assert.deepEqual(s.win('B', 1).unlocked.map(i => i.id), ['stripe']); assert.ok(s.wear('ball', 'stripe'));
  for (const l of Object.values(ITEMS)) for (const i of l.slice(1)) assert.ok(!!i.price !== !!i.stars, i.id);
  assert.ok(Math.max(...Object.values(ITEMS).flat().map(i => i.stars || 0)) <= 150);
});
test('a streak forgives one missed day, and pays once a day', () => {
  const s = new Save(store()); assert.equal(s.daily('2026-12-30').streak, 1); assert.equal(s.daily('2026-12-30'), null); assert.equal(s.daily('2026-12-31').streak, 2); assert.equal(s.daily('2027-01-02').streak, 3);
  assert.equal(s.streak('2027-01-04'), 3); assert.equal(s.streak('2027-01-05'), 0); assert.equal(s.daily('2027-01-06').streak, 1); assert.equal(dayNumber('2027-01-01') - dayNumber('2026-12-31'), 1);
});
test('awards and daily goals pay once', () => {
  const s = new Save(store()); assert.deepEqual(s.count('wins').map(a => a.name).filter(n => n === 'First roll'), ['First roll']); assert.ok(!s.count('wins').some(a => a.name === 'First roll'));
  const g = s.today()[0], paid = s.count(g.id, 99).filter(a => a.kind === 'Daily goal'); assert.equal(paid.length, 1); assert.equal(s.count(g.id, 99).filter(a => a.kind === 'Daily goal').length, 0);
  assert.equal(new Set(s.today().map(x => x.id)).size, 3); assert.equal(s.today('2030-01-01').some(x => x.paid), false);
  assert.equal(new Set(AWARDS.map(a => a.id)).size, AWARDS.length);
});
test('levels open in order with two to spare', () => {
  const s = new Save(store()), l = 'ABCDEFG'.split('').map(name => ({ name })); assert.deepEqual(l.map((_, i) => s.open(l, i)), [true, true, true, false, false, false, false]); s.win('C', 1); assert.ok(s.open(l, 5)); assert.ok(!s.open(l, 6));
});
