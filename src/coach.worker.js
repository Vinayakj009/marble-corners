// Works out hints, par and gem places away from the page, so the game never stutters.
import { Sim } from './sim.js';
import { solveFrom } from './solve.js';
import { extras } from './extras.js';
onmessage = ({ data: { id, sim, level } }) => {
  if (level) return postMessage({ id, ...extras(level, 3e5) });
  const s = Object.setPrototypeOf(sim, Sim.prototype);
  let r = solveFrom(s, 3, 1.2e5), cleared = false;
  if (!r?.blocks && s.blocks.length) { s.blocks = []; for (const e of s.balls) if (e.state === 'run') s.aim(e); r = solveFrom(s, 3, 1.2e5); cleared = true; } // the blocks already set are in the way
  postMessage({ id, block: r?.blocks?.[0] || null, done: !!r?.blocks && !r.blocks.length, cleared });
};
