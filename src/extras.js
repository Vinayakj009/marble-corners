// Par and the gem's place are worked out from a level, so they stay right when a level is edited.
import { Sim } from './sim.js';
import { solve, wins } from './solve.js';
export const hash = level => {
  const { name, hint, gem, ...rest } = level, s = JSON.stringify(rest);
  let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
// The gem goes on a tile that some winning run crosses, but, where possible, the shortest one does not.
// Par is then the fewest blocks that bring every ball home and take the gem, so one run can always earn all three stars.
// blocks is such a run.
export function extras(level, budget = 4e5) {
  const e = place(level, budget);
  return e.gem ? { ...e, ...full(level, e.gem, budget) || {} } : e;
}
export function full(level, gem, budget = 4e5) {
  for (let n = 0; n <= 5; n++) {
    let best = null;
    wins(level, n, budget, r => { if (r.seen.has(gem.join()) && r.steps <= level.time * .9 && (!best || r.steps < best.steps)) best = r; });
    if (best) return { par: n, blocks: best.blocks };
  }
  return null;
}
function place(level, budget) {
  const best = solve(level, 4, budget);
  if (!best || best.unknown) return { par: 0, gem: null, blocks: [] };
  const plain = new Set(), idle = new Sim(level);
  do { idle.depart(); idle.arrive(); idle.balls.forEach(e => plain.add(e.x + ',' + e.y)); } while (idle.status === 'running');
  const first = new Set(), run = new Sim(level); best.blocks.forEach(b => run.put(b));
  do { run.depart(); run.arrive(); run.balls.forEach(e => first.add(e.x + ',' + e.y)); } while (run.status === 'running');
  const free = new Sim(level);
  let spare = null;
  for (const n of [Math.max(2, best.par), Math.max(2, best.par) + 1]) {
    const count = new Map();
    let total = 0;
    wins(level, n, budget, ({ seen, steps }) => {
      if (steps > level.time * .8) return;
      total++; for (const k of seen) if (!plain.has(k) && free.isFloor(...k.split(',').map(Number))) count.set(k, (count.get(k) || 0) + 1);
    });
    // Prefer a tile a fair share of the winning runs cross: a detour, not a needle in a haystack.
    const sorted = [...count].sort((a, b) => Math.abs(a[1] / total - .18) - Math.abs(b[1] / total - .18) || (a[0] < b[0] ? -1 : 1)).map(([k]) => k);
    const pick = sorted.find(k => !first.has(k));
    if (pick) return { par: best.par, gem: pick.split(',').map(Number), blocks: best.blocks };
    spare ||= sorted[0]; // on the shortest route, if nothing better turns up
  }
  if (spare) return { par: best.par, gem: spare.split(',').map(Number), blocks: best.blocks };
  return { par: best.par, gem: null, blocks: best.blocks };
}
