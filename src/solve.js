import { Sim, halves } from './sim.js';
// Finds the fewest blocks that win when all are set after `delay` steps of play.
// Branches only on tiles a ball really reaches, so the search is complete.
function search(start, max, budget) {
  let work = 0;
  const run = (sim, empty, left) => {
    for (;;) {
      if (++work > budget) return 'budget';
      const s0 = sim.clone(); s0.depart();
      const e = s0.balls.find(e => e.state === 'run' && e.goal < 0 && !empty.has(e.tx + ',' + e.ty)
        && !sim.blockAt(e.tx, e.ty) && sim.isFloor(e.tx, e.ty));
      if (e) {
        if (left > 0) for (const rot of halves(e.tx, e.ty)) {
          const b = { x: e.tx, y: e.ty, rot }, s = sim.clone(); s.put(b);
          // Once a block is used up its tile stays empty, so never build there twice.
          const r = run(s, new Set(empty).add(b.x + ',' + b.y), left - 1);
          if (r === 'budget') return r;
          if (r) return { steps: r.steps, blocks: [b, ...r.blocks] };
        }
        empty.add(e.tx + ',' + e.ty);
        continue;
      }
      s0.arrive(); sim = s0;
      if (sim.status === 'won') return { steps: sim.steps, blocks: [] };
      if (sim.status !== 'running') return null;
    }
  };
  for (let n = 0; n <= max; n++) {
    const s = start.clone();
    const r = run(s, new Set(s.balls.flatMap(b => [b.x + ',' + b.y, b.tx + ',' + b.ty])), n);
    if (r === 'budget') return { unknown: true };
    if (r) return { par: n, ...r };
  }
  return null;
}
export function solve(level, max = 4, budget = 5e6, delay = 0) {
  const s = new Sim(level);
  for (let i = 0; i < delay; i++) { s.depart(); s.arrive(); if (s.status !== 'running') return null; }
  return search(s, max, budget);
}
// The same, from the middle of a game: which blocks would win from here?
export function solveFrom(live, max = 4, budget = 3e5) {
  const s = live.clone();
  for (const e of s.balls) if (e.state === 'run' && e.goal >= 0) s.goals[e.goal].full = false; // it is aimed again
  return search(s, max, budget);
}
// Calls each(sim) for every winning run with up to n blocks, as far as the budget goes.
export function wins(level, n, budget, each) {
  const start = new Sim(level);
  let work = 0;
  const run = (sim, empty, left, blocks, seen) => {
    seen = new Set(seen); empty = new Set(empty);
    for (;;) {
      if (++work > budget) return;
      const s0 = sim.clone(); s0.depart();
      const e = s0.balls.find(e => e.state === 'run' && e.goal < 0 && !empty.has(e.tx + ',' + e.ty) && !sim.blockAt(e.tx, e.ty) && sim.isFloor(e.tx, e.ty));
      if (e) {
        const k = e.tx + ',' + e.ty; empty.add(k);
        if (left > 0) for (const rot of halves(e.tx, e.ty)) { const b = { x: e.tx, y: e.ty, rot }, s = sim.clone(); s.put(b); run(s, empty, left - 1, [...blocks, b], seen); }
        continue;
      }
      s0.arrive(); sim = s0;
      for (const b of sim.balls) if (b.state === 'run') seen.add(b.x + ',' + b.y);
      if (sim.status === 'won') return each({ blocks, seen, steps: sim.steps });
      if (sim.status !== 'running') return;
    }
  };
  run(start, new Set(start.balls.map(b => b.x + ',' + b.y)), n, [], new Set());
}
