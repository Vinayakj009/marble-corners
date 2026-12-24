// Random boards, shared by the level and pool generators.
import { Sim, COLORS } from '../src/sim.js';
let seed = 1; // set per level, so levels can be built side by side in any order
export const setSeed = n => { seed = n; };
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
const int = n => Math.floor(rnd() * n), pick = a => a[int(a.length)];
const SPIN = { '^': 'v', v: '^', '<': '>', '>': '<', 0: '2', 1: '3', 2: '0', 3: '1' }, MIRROR = { '<': '>', '>': '<', 0: '3', 3: '0', 1: '2', 2: '1' };

export function board(s) {
  const cells = Array.from({ length: s.h }, () => Array(s.w).fill('.'));
  const half = rnd() < .5; // half-turn symmetry, otherwise left-right mirror
  for (const [t, n] of Object.entries(s.put)) {
    if (!'#~AB*'.includes(t)) continue;
    for (let left = n, tries = 0; left > 0 && tries < 200; tries++) {
      const x = int(s.w), y = int(s.h), x2 = s.w - 1 - x, y2 = half ? s.h - 1 - y : y;
      if (cells[y][x] !== '.' || cells[y2][x2] !== '.') continue;
      const c = t === 'A' ? pick(['^', 'v', '<', '>']) : t === 'B' ? pick(['0', '1', '2', '3']) : t;
      if (x === x2 && !half && '<>0123'.includes(c)) continue;
      cells[y][x] = c; left--;
      if (left > 0 && (x !== x2 || y !== y2)) { cells[y2][x2] = half ? SPIN[c] || c : MIRROR[c] || c; left--; }
    }
  }
  const free = [];
  cells.forEach((r, y) => r.forEach((c, x) => { if (c === '.') free.push([x, y]); }));
  const take = () => free.splice(int(free.length), 1)[0];
  const level = { name: s.name, ...(s.hint && { hint: s.hint }), map: cells.map(r => r.join('')), balls: [], goals: [] };
  for (let i = 0; i < s.balls; i++) {
    level.balls.push({ at: take(), dir: pick(['U', 'R', 'D', 'L']) });
    const l = { at: take() };
    l.open = pick(['U', 'R', 'D', 'L']); if (i < (s.put.T || 0)) l.turn = pick([3, 4, 5]);
    level.goals.push(l);
  }
  for (let i = 0; i < (s.put.C || 0); i++) {
    level.goals[i].color = COLORS[1 + i % 2];
    if (i && rnd() < .5) level.balls[i].color = COLORS[1];
  }
  if (s.put.W) level.wells = Array.from({ length: s.put.W }, () => [take(), take()]);
  if (s.put.P) level.dyes = Array.from({ length: s.put.P }, (_, i) => ({ at: take(), color: COLORS[1 + i % 2] }));
  return level;
}
export function replay(level, blocks) {
  const sim = new Sim(level), count = {}, seen = new Set();
  blocks.forEach(b => sim.put(b));
  do { sim.depart(); for (const e of sim.arrive()) count[e.type] = (count[e.type] || 0) + 1; sim.balls.forEach(e => seen.add(e.x + ',' + e.y)); } while (sim.status === 'running');
  return { count, seen: seen.size, status: sim.status };
}
