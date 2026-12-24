import { solve } from './solve.js';
import { validate } from './sim.js';
// Fair means it can still be won after only watching for the first steps.
onmessage = ({ data: { id, level } }) => {
  if (validate(level).length) return postMessage({ id, invalid: true });
  const now = solve(level, 4, 6e5), ok = r => !!r && !r.unknown;
  postMessage({ id, now, fair: ok(now) && [8, 16].map(d => ok(solve(level, 4, 6e5, d))) });
};
