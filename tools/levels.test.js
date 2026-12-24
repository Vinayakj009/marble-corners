import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, Sim, halfAt } from '../src/sim.js';
import { solve, solveFrom } from '../src/solve.js';
import { extras, full, hash } from '../src/extras.js';
import { problems } from '../src/edit.js';
import { format } from '../src/levels/format.js';
const levels = JSON.parse(readFileSync(new URL('../src/levels/levels.json', import.meta.url)));
levels.forEach((l, i) => test(`${i + 1} ${l.name}`, t => {
  assert.deepEqual(validate(l), []);
  const s = solve(l);
  assert.ok(s && !s.unknown, 'has a solution');
  assert.ok(s.par > 0, 'needs at least one block');
  for (const d of [8, 16]) { const c = solve(l, 4, 5e6, d); assert.ok(c && !c.unknown, `still winnable after watching for ${d} steps`); }
  t.diagnostic(`par ${s.par}, ${s.steps} steps of ${l.time}: ${JSON.stringify(s.blocks)}`);
}));
const base = { name: 't', map: ['.....', '.....', '.....'], time: 30 };
const play = s => { while (s.status === 'ready' || s.status === 'running') { s.depart(); s.arrive(); } return s; };
test('the level set can be saved as it stands', () => {
  assert.deepEqual(problems(levels), []);
  assert.deepEqual(JSON.parse(format(levels)), levels);
});
const ball = (at, dir) => [{ at, dir }];
test('a block turns the ball left or right by the side it enters', () => {
  // rot 0 is open up and right: rolling down into it exits right, rolling left into it exits up.
  const down = new Sim({ ...base, balls: ball([1, 0], 'D'), goals: [{ at: [4, 1], open: 'L' }] });
  down.put({ x: 1, y: 1, rot: 0 }); play(down);
  assert.equal(down.status, 'won'); assert.equal(down.blocks.length, 0); assert.equal(down.used, 1);
  const left = new Sim({ ...base, balls: ball([4, 1], 'L'), goals: [{ at: [1, 0], open: 'D' }] });
  left.put({ x: 1, y: 1, rot: 0 }); play(left);
  assert.equal(left.status, 'won');
  left.reset(); assert.equal(left.blocks.length, 1, 'reset brings it back');
});
test('the two solid sides reflect, and that spends the block', () => {
  for (const [at, dir, goal] of [[[1, 1], 'R', [0, 1]], [[3, 2], 'U', null]]) {
    const s = new Sim({ ...base, balls: ball(at, dir), goals: [{ at: goal || [4, 0], open: 'R' }] });
    s.put({ x: 3, y: 1, rot: 0 });
    let hit = false;
    while (!hit) { s.depart(); hit = s.arrive().some(e => e.type === 'crack'); }
    assert.notEqual(s.balls[0].dir, dir); assert.equal(s.blocks.length, 0);
  }
});
test('each square offers its two triangles', () => {
  const s = new Sim({ ...base, balls: ball([0, 1], 'R'), goals: [{ at: [0, 0], open: 'R' }] });
  assert.equal(halfAt(2, 0, -.3, -.3), 1); assert.equal(halfAt(2, 0, .3, .3), 3);   // split "/"
  assert.equal(halfAt(3, 0, .3, -.3), 2); assert.equal(halfAt(3, 0, -.3, .3), 0);   // split "\\"
  assert.equal(s.tap(3, 0, 2), 'placed'); assert.equal(s.blocks[0].rot, 2);
  assert.equal(s.tap(3, 0, 0), 'removed'); assert.equal(s.blocks.length, 0);
  assert.deepEqual([1, 2, 3].map(() => s.tap(2, 0)), ['placed', 'removed', 'placed']);
});
test('hoods, colours and water', () => {
  const e = [{ at: [0, 1], dir: 'R' }];
  assert.equal(play(new Sim({ ...base, balls: e, goals: [{ at: [4, 1], open: 'L' }] })).status, 'won');
  assert.equal(play(new Sim({ ...base, balls: e, goals: [{ at: [4, 1], open: 'R' }] })).status, 'late');
  assert.equal(play(new Sim({ ...base, balls: e, goals: [{ at: [4, 1], open: 'L', color: 'rose' }] })).status, 'late');
  assert.equal(play(new Sim({ ...base, balls: e, dyes: [{ at: [2, 1], color: 'rose' }], goals: [{ at: [4, 1], open: 'L', color: 'rose' }] })).status, 'won');
  assert.equal(play(new Sim({ ...base, map: ['.....', '..~..', '.....'], balls: e, goals: [{ at: [4, 1], open: 'L' }] })).status, 'sunk');
});
test('bad levels are reported', () => {
  assert.ok(validate({ ...base, balls: [{ at: [9, 9], dir: 'R' }], goals: [] }).length >= 2);
});
test('blocks are unlimited', () => {
  const s = new Sim({ ...base, balls: ball([0, 1], 'R'), goals: [{ at: [0, 0], open: 'R' }] });
  let n = 0;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) if (s.tap(x, y) === 'placed') n++;
  assert.equal(n, 13); assert.equal(s.used, 13);
});
test('a stone turn turns the ball, reflects on its solid sides, and stays', () => {
  const map = ['.....', '...3.', '.....']; // open left and up
  const turned = new Sim({ ...base, map, balls: ball([0, 1], 'R'), goals: [{ at: [3, 0], open: 'D' }] });
  play(turned); assert.equal(turned.status, 'won'); assert.equal(turned.steps, 4);
  const hit = new Sim({ ...base, map, balls: ball([4, 1], 'L'), goals: [{ at: [0, 0], open: 'R' }] });
  hit.depart(); assert.deepEqual(hit.arrive().map(e => e.type), ['bump']); assert.equal(hit.balls[0].dir, 'R'); assert.equal(hit.tile(3, 1), '3');
});
test('a ball whose way out of a stone turn is blocked turns again inside it', () => {
  const map = ['.....', '...3.', '.....']; // open left and up
  const wall = new Sim({ ...base, map: ['...#.', ...map.slice(1)], balls: ball([1, 1], 'R'), goals: [{ at: [0, 1], open: 'R' }] });
  play(wall); assert.equal(wall.status, 'won');
  const own = new Sim({ ...base, map, balls: ball([1, 1], 'R'), goals: [{ at: [0, 1], open: 'R' }] });
  own.put({ x: 3, y: 0, rot: 0 }); // its solid bottom closes the exit
  play(own); assert.equal(own.status, 'won'); assert.equal(own.blocks.length, 0);
});
const rolling = (at, dir, goal, steps) => { const s = new Sim({ ...base, balls: ball(at, dir), goals: [goal] }); for (let i = 0; i < steps; i++) { s.depart(); s.arrive(); } s.depart(); return s; };
test('a block set on the tile a ball is entering turns it, or does nothing on a solid side', () => {
  const s = rolling([0, 1], 'R', { at: [2, 0], open: 'D' }, 1); // rolling from 1 to 2
  assert.equal(s.tap(2, 1, 1, .7), null); assert.equal(s.used, 0); assert.equal(s.balls[0].dir, 'R');
  assert.equal(s.tap(2, 1, 3, .7), 'placed'); s.arrive(); play(s); assert.equal(s.status, 'won');
  const early = rolling([0, 1], 'R', { at: [2, 0], open: 'D' }, 1);
  assert.equal(early.tap(2, 1, 1, .1), 'placed'); assert.equal(early.arrive()[0].type, 'crack');
});
test('a block set on the tile a ball is leaving still catches it', () => {
  const s = rolling([0, 1], 'R', { at: [2, 0], open: 'D' }, 2); // past the middle of 2
  assert.equal(s.tap(2, 1, 1, .4), null); assert.equal(s.used, 0);
  assert.equal(s.tap(2, 1, 3, .4), 'caught'); assert.equal(s.used, 1); assert.equal(s.balls[0].dir, 'U');
  s.arrive(); assert.equal(s.status, 'won');
  const gone = rolling([0, 1], 'R', { at: [2, 0], open: 'D' }, 2);
  assert.equal(gone.tap(2, 1, 1, .6), 'placed'); assert.equal(gone.balls[0].dir, 'R');
});
test('a block set under a ball that is bouncing off a wall turns it on the way back', () => {
  const s = rolling([0, 1], 'R', { at: [4, 0], open: 'D' }, 4); // at the right edge
  assert.ok(s.balls[0].bump); assert.equal(s.tap(4, 1, 2, .4), null); // solid towards the wall
  assert.equal(s.tap(4, 1, 0, .4), 'placed'); s.arrive(); assert.equal(s.balls[0].dir, 'U'); assert.equal(s.blocks.length, 0);
  play(s); assert.equal(s.status, 'won');
});
const pair = (first, second, sinks, extra = {}) => new Sim({ ...base, balls: [first, second], goals: [{ at: [2, 1], open: 'L', ...(sinks && { sinks }), ...extra }, { at: [4, 1], open: 'L' }] });
const A = { at: [1, 1], dir: 'R' }, B = { at: [0, 1], dir: 'R' };
test('a full goal that closes reflects the next ball, and one that sinks lets it across', () => {
  const closes = pair(A, B, false); closes.depart(); closes.arrive(); closes.depart();
  assert.ok(closes.balls[1].bump); assert.equal(play(closes).status, 'late');
  assert.equal(play(pair(A, B, true)).status, 'won');
});
test('of two balls entering together one goes in, and the other is reflected or sent across', () => {
  const closes = pair(A, A, false); closes.depart(); assert.deepEqual(closes.balls.map(e => e.bump), [false, true]);
  closes.arrive(); assert.deepEqual(closes.balls.map(e => [e.state, e.x, e.dir]), [['home', 2, 'R'], ['run', 1, 'L']]);
  const sinks = pair(A, A, true); sinks.depart(); sinks.arrive();
  assert.deepEqual(sinks.balls.map(e => [e.state, e.x, e.dir]), [['home', 2, 'R'], ['run', 2, 'R']]);
  assert.equal(play(sinks).status, 'won');
});
test('a sinking goal is solid until it has gone down, whichever ball comes first', () => {
  const side = { at: [2, 0], dir: 'D' };
  for (const balls of [[A, side], [side, A]]) {
    const s = pair(...balls, true); s.depart(); const e = s.balls[balls.indexOf(side)];
    assert.ok(e.bump); s.arrive(); s.depart(); s.arrive(); s.depart(); // up to the edge and back
    for (let i = 0; i < 6 && !(e.x === 2 && e.y === 1); i++) { s.arrive(); s.depart(); }
    assert.deepEqual([e.x, e.y], [2, 1]);
  }
  const wrong = pair({ ...A, color: 'rose' }, A, true, { color: 'amber' }); wrong.depart(); assert.deepEqual(wrong.balls.map(e => e.bump), [true, false]);
});
test('catching a ball outside a goal frees the goal for the ball beside it', () => {
  const s = new Sim({ ...base, balls: [B, B], goals: [{ at: [2, 1], open: 'L', sinks: true }] }); s.depart(); s.arrive(); s.depart();
  assert.deepEqual(s.balls.map(e => e.goal), [0, -1]);
  assert.equal(s.tap(1, 1, 3, .3), 'caught'); assert.equal(s.balls[0].dir, 'U'); assert.deepEqual(s.balls.map(e => e.goal), [-1, 0]);
});
const known = JSON.parse(readFileSync(new URL('../src/levels/extras.json', import.meta.url))), pool = JSON.parse(readFileSync(new URL('../src/levels/pool.json', import.meta.url)));
test('every level has a par and a gem', () => {
  for (const l of levels) { const x = known[hash(l)] || extras(l); assert.ok(x.par > 0, l.name); assert.ok(x.gem, l.name + ' has a gem'); }
});
test('one run can earn all three stars, on every level and every daily puzzle', () => {
  for (const l of [...levels.map(l => ({ ...l, ...(known[hash(l)] || extras(l)) })), ...pool.daily.map(l => ({ ...l, ...full(l, l.gem), par: l.par }))]) {
    const s = new Sim(l); l.blocks.forEach(b => assert.ok(s.put(b) !== false)); play(s);
    assert.equal(s.status, 'won', l.name); assert.equal(s.gem, null, l.name + ' gem taken'); assert.ok(s.used <= l.par, l.name + ' within ' + l.par);
  }
});
test('Rush and daily boards are valid and can be won', () => {
  assert.ok(pool.rush.length >= 80 && pool.daily.length >= 50);
  for (const l of [...pool.rush, ...pool.daily]) { assert.deepEqual(validate(l), []); const s = solve(l, 4, 1e6); assert.ok(s?.blocks); assert.ok(l.gem ? s.par <= l.par : s.par === l.par); }
});
test('a gem is picked up once, and comes back on a rewind', () => {
  const s = new Sim({ ...base, gem: [2, 1], balls: ball([0, 1], 'R'), goals: [{ at: [4, 1], open: 'L' }] }); let n = 0;
  while (s.status !== 'won') { s.depart(); n += s.arrive().filter(e => e.type === 'gem').length; }
  assert.equal(n, 1); assert.equal(s.gem, null); s.reset(); assert.deepEqual(s.gem, [2, 1]);
});
test('a hint from the middle of a game wins when it is followed', () => {
  for (const l of levels.slice(0, 20)) for (const wait of [1, 5]) {
    const s = new Sim(l); for (let i = 0; i < wait; i++) { s.depart(); s.arrive(); } if (s.status !== 'running') continue;
    s.depart(); const r = solveFrom(s, 3, 3e5); if (!r?.blocks) continue;
    r.blocks.forEach(b => s.put(b)); s.arrive(); play(s); assert.equal(s.status, 'won', l.name + ' after ' + wait);
  }
});
