// Builds src/levels/pool.json: small boards for Rush, in rising tiers, and larger ones for the daily puzzle.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { validate } from '../src/sim.js';
import { solve } from '../src/solve.js';
import { extras } from '../src/extras.js';
import { board, replay, setSeed } from './boards.js';
const R = [
  [{}, { '#': 3 }, { '#': 5 }],
  [{ '#': 4, A: 3 }, { '#': 4, B: 4 }, { '#': 5, '~': 2 }],
  [{ '#': 4, '*': 2 }, { '#': 4, W: 1 }, { '#': 3, A: 4, B: 3 }, { '#': 4, P: 1, C: 1 }],
];
const D = [{ '#': 8, A: 4 }, { '#': 8, B: 6 }, { '#': 6, '~': 4, W: 1 }, { '#': 6, '*': 3, B: 4 }, { '#': 6, P: 2, C: 1, A: 4 }, { '#': 6, T: 1, B: 4 }, { '#': 8, W: 1, A: 4 }];
const jobs = [];
for (let i = 0; i < 96; i++) { const t = Math.floor(i / 32); jobs.push({ set: 'rush', tier: t, s: { name: 'Rush', w: 7, h: 7, par: t === 0 ? 1 : 1 + i % 2, balls: t === 2 && i % 5 === 0 ? 2 : 1, put: R[t][i % R[t].length] } }); }
for (let i = 0; i < 60; i++) jobs.push({ set: 'daily', s: { name: 'Daily', w: 9, h: i % 2 ? 7 : 9, par: 2 + (i % 3 === 2), balls: 1 + i % 2, put: D[i % D.length] } });
function make({ set, tier, s }) {
  const stop = Date.now() + 20000;
  while (Date.now() < stop) {
    const l = board(s); l.time = set === 'rush' ? 60 : 70;
    if (validate(l).length) continue;
    const a = solve(l, s.par, 30000);
    if (!a || a.unknown || a.par !== s.par || a.steps < 6 || a.steps > (set === 'rush' ? 16 : 34) || replay(l, a.blocks).status !== 'won') continue;
    if (set === 'rush') { if (!solve(l, s.par + 1, 1e5, 6)?.blocks) continue; return { tier, ...l, time: 999, par: s.par }; }
    l.time = Math.ceil((a.steps * 2.2 + 45) / 5) * 5;
    if (![8, 16].every(d => solve(l, s.par + 1, 3e5, d)?.blocks)) continue;
    const e = extras(l, 1.5e5); if (!e.gem) continue;
    return { ...l, par: e.par, gem: e.gem };
  }
  return null;
}
if (!isMainThread) parentPort.on('message', i => { setSeed(977 + i * 7919); parentPort.postMessage([i, make(jobs[i])]); });
else {
  const out = [], todo = jobs.map((_, i) => i);
  await Promise.all(Array.from({ length: Math.max(2, availableParallelism() - 3) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const i = todo.shift(); if (i === undefined) w.terminate().then(ok); else w.postMessage(i); };
    w.on('message', ([i, l]) => { out[i] = l; next(); }); w.on('error', no); next();
  })));
  const pool = { rush: [], daily: [] };
  jobs.forEach((j, i) => { if (out[i]) pool[j.set].push(out[i]); });
  writeFileSync(new URL('../src/levels/pool.json', import.meta.url), JSON.stringify(pool).replace(/\},\{"(name|tier)/g, '},\n{"$1') + '\n');
  console.log('rush', pool.rush.length, 'daily', pool.daily.length);
}
