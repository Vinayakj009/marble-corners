// Builds src/levels/levels.json: two hand-made ones plus generated ones.
// Each generated level is the best of many random boards that the solver proves
// winnable, and whose shortest solution really uses the chapter's blocks.
// Search time is capped, so a rerun can pick different boards. Run: npm run levels -- --all
// Rebuild only some: npm run levels -- "Knock On" "Moat"
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Sim, validate } from '../src/sim.js';
import { board, replay, setSeed } from './boards.js';
import { solve } from '../src/solve.js';
import { format } from '../src/levels/format.js';
const FILE = new URL('../src/levels/levels.json', import.meta.url);
const FIRST = {
  name: 'First Roll',
  hint: 'Every square is two triangles. Tap one in the path of the ball to fill it with a block. The ball turns the corner, and the block is gone.',
  map: Array(7).fill('.........'),
  balls: [{ at: [0, 4], dir: 'R' }], goals: [{ at: [6, 1], open: 'D' }], time: 90,
};
// need: event types the solution must include. put: how many of each thing to place.
const g = (name, w, h, par, balls, put, need = [], hint) => ({ name, w, h, par, balls, put, need, hint });
const plan = [
  FIRST,
  g('Zigzag', 7, 7, 2, 1, {}, ['turn2'], 'A goal only takes a ball through its open side. Its walls bounce the ball back.'),
  g('Two by Two', 7, 7, 2, 2, {}, [], 'Two balls need two goals. They roll straight through each other.'),
  g('Round the Cairn', 7, 7, 1, 1, { '#': 5 }, ['turn'], 'Balls bounce straight back off stones, just as they do off the edge.'),
  g('Kerbstones', 7, 7, 2, 1, { '#': 8 }, ['turn2']),
  g('Puddles', 7, 7, 2, 1, { '#': 4, '~': 4 }, ['turn'], 'Keep balls out of the water. One splash ends the run.'),
  g('Courtyard', 9, 7, 2, 2, { '#': 10 }, ['turn']),
  {
    name: 'Knock On',
    hint: 'Two sides of a block are solid. Hit there, it bounces the ball straight back, and that uses it up too.',
    map: ['........2', '..#......', '......#..', '~.......3', '..#......', '.....#...', '.........'],
    balls: [{ at: [1, 0], dir: 'R' }], goals: [{ at: [0, 0], open: 'R' }], time: 80,
  },
  g('Stepping Stones', 9, 7, 3, 1, { '#': 8, '~': 4 }, ['turn2']),
  g('Night Watch', 9, 9, 3, 2, { '#': 12, '~': 2 }, ['turn2']),
  g('Arrows', 7, 7, 1, 1, { '#': 2, A: 5 }, ['arrow', 'turn'], 'Arrow tiles send a ball the way they point.'),
  g('Side Wind', 7, 7, 2, 1, { '#': 4, A: 6 }, ['arrow']),
  g('Stone Corner', 7, 7, 2, 1, { '#': 4, B: 6 }, ['corner', 'turn'], 'A stone turn works like your blocks, but it never goes away.'),
  g('Bellows', 9, 7, 2, 2, { '#': 6, A: 8 }, ['arrow']),
  g('Stonework', 9, 7, 2, 2, { '#': 6, B: 8 }, ['corner']),
  g('Crosswind', 9, 7, 3, 1, { '#': 8, A: 6, B: 4 }, ['arrow', 'corner']),
  g('Harbour Wall', 9, 7, 2, 2, { '~': 8, A: 6 }, ['arrow']),
  g('Pinball Alley', 9, 9, 3, 1, { '#': 6, B: 12 }, ['corner']),
  g('Chimney', 7, 9, 2, 2, { '#': 8, A: 8 }, ['arrow', 'turn']),
  g('Gale Warning', 9, 9, 3, 2, { '#': 8, A: 8, B: 6 }, ['arrow', 'corner']),
  g('One Way In', 7, 7, 1, 1, { '#': 4, B: 4 }, ['turn']),
  g('Back Door', 7, 7, 2, 1, { '#': 6, B: 2 }, ['turn']),
  g('Two Porches', 9, 7, 2, 2, { '#': 6, A: 4 }, ['turn']),
  g('Weathercock', 7, 7, 1, 1, { '#': 6, '*': 2 }, ['cock', 'turn'], 'A weathercock turns the first ball to its right, the next to its left, and so on.'),
  g('Rooftops', 9, 7, 2, 2, { '#': 6, '*': 4 }, ['cock']),
  g('Change of Mind', 9, 7, 2, 1, { '#': 6, '*': 3 }, ['cock2']),
  g('Sheltered', 9, 7, 3, 1, { '#': 6, A: 6 }, ['arrow']),
  g('Moat', 9, 9, 2, 1, { '#': 6, B: 4, '~': 8 }, ['turn']),
  g('Steeple', 9, 9, 3, 2, { '#': 8, '*': 3, B: 4 }, ['cock', 'corner']),
  g('Storm Porch', 9, 7, 2, 2, { '#': 6, '*': 3, A: 6 }, ['cock', 'arrow']),
  g('Dye House', 7, 7, 1, 1, { '#': 4, B: 2, P: 1, C: 1 }, ['dye', 'turn'], 'A coloured goal wants a ball of the same colour. Dye pots recolour any ball that passes.'),
  g('Blue Hour', 7, 7, 2, 1, { '#': 6, P: 1, C: 1 }, ['dye']),
  g('Swap Shop', 9, 7, 3, 2, { '#': 8, P: 2, C: 2 }, ['dye']),
  g('Rinse', 9, 7, 3, 1, { '#': 8, '~': 2, B: 2, P: 2, C: 1 }, ['dye']),
  g('Two Wells', 7, 7, 1, 1, { '#': 6, W: 1 }, ['well', 'turn'], 'A ball that drops into a well climbs out of its twin, still heading the same way.'),
  g('Down and Out', 7, 7, 2, 1, { '#': 6, W: 1 }, ['well']),
  g('Echo', 9, 7, 2, 2, { '#': 8, W: 1 }, ['well']),
  g('Bucket Chain', 9, 7, 2, 1, { '#': 8, W: 2 }, ['well2']),
  g('Ink Well', 9, 9, 3, 1, { '#': 10, W: 1, P: 1, C: 1 }, ['well', 'dye']),
  g('Market Day', 9, 7, 2, 2, { '#': 6, A: 6, W: 1, P: 2, C: 2 }, ['well', 'dye']),
  g('Turning Goal', 7, 7, 1, 1, { '#': 4, T: 1 }, ['turn'], 'These walls make a quarter turn every few steps. Arrive when the opening faces you.'),
  g('Slow Turn', 7, 7, 2, 1, { '#': 6, T: 1 }, ['turn']),
  g('Carousel', 9, 7, 2, 1, { '~': 6, A: 6, T: 1 }, ['arrow']),
  g('Two Clocks', 9, 7, 2, 2, { '#': 8, T: 2 }, ['turn']),
  g('Undertow', 9, 9, 2, 1, { '#': 6, B: 2, '~': 4, W: 1, T: 1 }, ['well', 'turn']),
  g('Paint and Stone', 9, 9, 3, 2, { '#': 6, B: 6, P: 2, C: 2 }, ['corner', 'dye']),
  g('Restless Roof', 9, 9, 3, 2, { '#': 6, '*': 4, A: 4, T: 1 }, ['cock', 'arrow']),
  g('Three Balls', 7, 7, 2, 3, { '#': 4, A: 4 }, ['turn'], 'Three balls this time. A block only serves the first one to reach it.'),
  g('Last Orders', 9, 7, 2, 2, { '#': 6, '*': 2, A: 4, W: 1, P: 1, C: 1 }, ['well', 'dye']),
  g('Grand Tour', 9, 9, 2, 3, { '#': 6, A: 8, B: 6, W: 1, T: 1 }, ['arrow', 'corner', 'turn']),
];

// Does a ball go home right away, before anyone can see what is happening?
const idle = level => { const s = new Sim(level); for (let i = 0; i < 8; i++) { s.depart(); if (s.arrive().some(e => e.type === 'home')) return true; } return false; };
function make(s) {
  let best = null, found = 0;
  const stop = Date.now() + 5000, give = Date.now() + 25000; // keeps the whole run short
  for (let i = 0; found < 8 && Date.now() < (best ? stop : give); i++) {
    const level = board(s);
    level.time = 50;
    if (validate(level).length) continue;
    const a = solve(level, s.par, 30000);
    if (!a || a.unknown || a.par !== s.par || a.steps < 8) continue;
    if (idle(level)) continue;
    const r = replay(level, a.blocks);
    if (r.status !== 'won') throw new Error('solver and game disagree on ' + s.name);
    if (!s.need.every(n => n.endsWith('2') ? r.count[n.slice(0, -1)] >= 2 : r.count[n])) continue;
    level.time = Math.ceil((a.steps * 2.2 + 45) / 5) * 5;
    const b = solve(level, s.par, 300000);
    if (!b || b.unknown || b.par !== s.par || b.steps > level.time * .6) continue;
    // Balls roll from the start, so it must still be winnable by someone who first watches for a while.
    if (![8, 16].every(d => { const c = solve(level, s.par + 1, 300000, d); return c && !c.unknown; })) continue;
    found++;
    const score = r.seen + 3 * Object.keys(r.count).length + 3 * (r.count.turn || 0) - Math.max(0, a.steps - 36);
    if (!best || score > best.score) best = { level, score };
  }
  return best?.level;
}
if (!isMainThread) {
  parentPort.on('message', i => { setSeed(Date.now() + i * 7919); parentPort.postMessage([i, make(plan[i])]); });
} else {
  const only = process.argv.slice(2).filter(a => a !== '--all'), old = JSON.parse(readFileSync(FILE));
  if (!only.length && !process.argv.includes('--all')) { console.error('This would replace every level, including ones made in the designer. Name the levels to rebuild, or pass --all.'); process.exit(1); }
  const out = plan.map(p => p.map ? p : null), todo = plan.map((_, i) => i).filter(i => !out[i] && (!only.length || only.includes(plan[i].name)));
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const i = todo.pop(); if (i === undefined) w.terminate().then(ok); else w.postMessage(i); };
    w.on('message', ([i, l]) => { out[i] = l; next(); }); w.on('error', fail); next();
  })));
  const wanted = plan.map((p, i) => [p.name, out[i]]).filter(([n]) => !only.length || only.includes(n));
  const missing = [...wanted.filter(w => !w[1]).map(w => w[0]), ...only.filter(n => !plan.some(p => p.name === n) || !old.some(l => l.name === n))];
  if (missing.length) { console.error('Nothing found for: ' + missing.join(', ') + '. levels.json is unchanged.'); process.exit(1); }
  const made = new Map(wanted), result = only.length ? old.map(l => made.get(l.name) || l) : wanted.map(w => w[1]);
  writeFileSync(FILE, format(result));
  console.log(`${wanted.length} levels rebuilt`);
}
