// Level editing with no page attached, so Node can test it.
import { turn, validate } from './sim.js';
const ARROW = { U: '^', R: '>', D: 'v', L: '<' };
const LISTS = ['balls', 'goals', 'dyes'];
export const SIZE = { min: 4, max: 14 };
const at = (p, x, y) => p[0] === x && p[1] === y;

export const blank = name => ({ name, map: Array(7).fill('.........'), balls: [{ at: [0, 4], dir: 'R' }], goals: [{ at: [6, 1], open: 'D' }], time: 70 });
const setTile = (l, x, y, c) => { l.map[y] = l.map[y].slice(0, x) + c + l.map[y].slice(x + 1); };
export function find(l, x, y) {
  for (const list of LISTS) { const item = (l[list] || []).find(i => at(i.at, x, y)); if (item) return { list, item }; }
  const well = (l.wells || []).find(w => w.some(p => at(p, x, y)));
  return well ? { list: 'wells', item: well } : null;
}
export function erase(l, x, y) {
  setTile(l, x, y, '.');
  const hit = find(l, x, y);
  if (hit) l[hit.list] = l[hit.list].filter(i => i !== hit.item);
  tidy(l);
}
function tidy(l) { for (const k of ['wells', 'dyes']) if (l[k] && !l[k].length) delete l[k]; }
function add(l, list, item) { (l[list] ||= []).push(item); }
// o = { dir, color, turn, sinks }. Using a tool on the same thing again turns it a quarter.
export function put(l, x, y, tool, o) {
  const tile = l.map[y][x], hit = find(l, x, y);
  if (tool === 'erase') return erase(l, x, y);
  if (tool === 'arrow') { const c = ARROW[o.dir], old = Object.keys(ARROW).find(d => ARROW[d] === tile); erase(l, x, y); return setTile(l, x, y, tile === c ? ARROW[turn(old, 1)] : c); }
  if (tool === 'corner') { const n = '0123'.indexOf(tile); erase(l, x, y); return setTile(l, x, y, String((n + 1) % 4)); }
  const plain = { stone: '#', water: '~', cock: '*' }[tool];
  if (plain) { erase(l, x, y); return setTile(l, x, y, plain); }
  const color = o.color ? { color: o.color } : {};
  if (tool === 'ball') {
    const dir = hit?.list === 'balls' && hit.item.dir === o.dir && (hit.item.color || '') === (o.color || '') ? turn(o.dir, 1) : o.dir;
    erase(l, x, y); add(l, 'balls', { at: [x, y], dir, ...color });
  } else if (tool === 'goal') {
    const same = hit?.list === 'goals' && hit.item.open === o.dir && (hit.item.color || '') === (o.color || '') && (hit.item.turn || 0) === (o.turn || 0) && !!hit.item.sinks === !!o.sinks;
    const open = same ? turn(o.dir, 1) : o.dir;
    erase(l, x, y); add(l, 'goals', { at: [x, y], open, ...(o.turn && { turn: o.turn }), ...(o.sinks && { sinks: true }), ...color });
  } else if (tool === 'dye') { erase(l, x, y); add(l, 'dyes', { at: [x, y], color: o.color || 'azure' }); }
}
export function putWells(l, a, b) {
  if (at(a, ...b)) return false;
  erase(l, ...a); erase(l, ...b); add(l, 'wells', [a, b]); return true;
}
// Grows or trims at the right and bottom; anything left off the board is dropped.
export function resize(l, w, h) {
  const fit = n => Math.max(SIZE.min, Math.min(SIZE.max, Math.round(n) || SIZE.min));
  w = fit(w); h = fit(h);
  l.map = Array.from({ length: h }, (_, y) => (l.map[y] || '').slice(0, w).padEnd(w, '.'));
  const on = p => p[0] < w && p[1] < h;
  for (const k of LISTS) if (l[k]) l[k] = l[k].filter(i => on(i.at));
  if (l.wells) l.wells = l.wells.filter(p => p.every(on));
  tidy(l);
}
// Problems that would stop the whole set from being saved.
export function problems(levels) {
  if (!Array.isArray(levels) || !levels.length) return ['There are no levels'];
  const out = [], names = new Map();
  levels.forEach((l, i) => {
    const n = `Level ${i + 1}`;
    if (typeof l?.name !== 'string' || !l.name.trim()) out.push(`${n} has no name`);
    else if (names.has(l.name)) out.push(`${n} has the same name as level ${names.get(l.name)}`);
    else names.set(l.name, i + 1);
    let errs; try { errs = validate(l); } catch { errs = ['cannot be read']; }
    errs.forEach(e => out.push(`${n}: ${e}`));
  });
  return out;
}
