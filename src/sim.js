// Game rules. No rendering and no timers here, so Node can run it too.
// One step = every ball crosses one tile: depart() picks targets, arrive() lands them.
export const DIRS = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };
export const ORDER = ['U', 'R', 'D', 'L'];
export const turn = (d, n) => ORDER[(ORDER.indexOf(d) + n + 4) % 4];
export const opposite = d => turn(d, 2);
const ARROWS = { '^': 'U', '>': 'R', 'v': 'D', '<': 'L' };
const TILES = '.#~0123^>v<*'; // 0-3 are stone turns, numbered like a block's rotation
const CORNERS = '0123';
export const COLORS = ['amber', 'azure', 'rose'];
const key = (x, y) => x + ',' + y;

// Returns a list of problems; an empty list means the level is usable.
export function validate(level) {
  const errs = [], used = new Map();
  if (!Array.isArray(level.map) || !level.map.length) return ['map is missing'];
  const h = level.map.length, w = level.map[0].length;
  level.map.forEach((r, y) => {
    if (r.length !== w) errs.push(`row ${y} is ${r.length} wide, expected ${w}`);
    for (const c of r) if (!TILES.includes(c)) errs.push(`unknown tile "${c}" in row ${y}`);
  });
  const claim = (at, what) => {
    if (!Array.isArray(at)) return errs.push(`${what} has no position`);
    const [x, y] = at;
    if (!(x >= 0 && y >= 0 && x < w && y < h)) return errs.push(`${what} is off the board`);
    if (level.map[y][x] !== '.') errs.push(`${what} is on a "${level.map[y][x]}" tile`);
    if (used.has(key(x, y))) errs.push(`${what} overlaps ${used.get(key(x, y))}`);
    used.set(key(x, y), what);
  };
  const color = (c, what) => { if (c && !COLORS.includes(c)) errs.push(`${what} has unknown color "${c}"`); };
  (level.balls || []).forEach((e, i) => {
    claim(e.at, `ball ${i}`); color(e.color, `ball ${i}`);
    if (!DIRS[e.dir]) errs.push(`ball ${i} has no direction`);
  });
  (level.goals || []).forEach((l, i) => {
    claim(l.at, `goal ${i}`); color(l.color, `goal ${i}`);
    if (!DIRS[l.open]) errs.push(`goal ${i} needs an open side`);
  });
  (level.wells || []).forEach((p, i) => { claim(p[0], `well ${i}a`); claim(p[1], `well ${i}b`); });
  (level.dyes || []).forEach((d, i) => { claim(d.at, `dye ${i}`); color(d.color, `dye ${i}`); });
  if (level.gem && !(level.map[level.gem[1]]?.[level.gem[0]] === '.')) errs.push('the gem is not on open floor');
  if (!level.balls?.length) errs.push('no balls');
  if ((level.balls || []).length !== (level.goals || []).length) errs.push('needs one goal per ball');
  if (!(level.time > 0)) errs.push('time must be a positive number of steps');
  return errs;
}

// A block is a cube with a corner path cut through it. sides[r] are its two open sides.
export const SIDES = [0, 1, 2, 3].map(i => [ORDER[i], ORDER[(i + 1) % 4]]);

// Each floor square is split into two triangles, and neighbours split the other way.
// Setting a block fills one triangle with its solid corner, so a square allows two rotations.
export const halves = (x, y) => (x + y) % 2 ? [2, 0] : [1, 3]; // upper triangle first
export const halfAt = (x, y, fx, fy) => halves(x, y)[((x + y) % 2 ? fy < fx : fx + fy < 0) ? 0 : 1];

const EDGE = .3; // up to here in a step, a ball has not touched the next tile's walls

export class Sim {
  constructor(level) {
    this.level = level;
    this.h = level.map.length; this.w = level.map[0].length;
    this.placed = [];            // every block the player set, kept for rewinds
    this.wells = new Map(); this.dyes = new Map();
    for (const [a, b] of level.wells || []) { this.wells.set(key(...a), b); this.wells.set(key(...b), a); }
    for (const d of level.dyes || []) this.dyes.set(key(...d.at), d.color);
    this.starts = new Set(level.balls.map(e => key(...e.at)));
    this.reset();
  }
  // Rewinds the run and brings back blocks that were used up.
  reset() {
    this.steps = 0; this.status = 'ready'; this.spent = 0; this.gem = this.level.gem || null; // an optional pickup
    this.placed = this.placed.filter((b, i) => !this.placed.slice(i + 1).some(n => n.x === b.x && n.y === b.y));
    this.blocks = [...this.placed];
    this.cocks = new Map();
    this.balls = this.level.balls.map(e => ({
      x: e.at[0], y: e.at[1], tx: e.at[0], ty: e.at[1], dir: e.dir, color: e.color || 'amber', state: 'run', bump: false, goal: -1, from: opposite(e.dir) }));
    this.goals = this.level.goals.map(l => ({ x: l.at[0], y: l.at[1], open: l.open, color: l.color || null, turn: l.turn || 0, sinks: !!l.sinks, full: false, shut: false }));
  }
  clone() {
    const s = Object.create(Sim.prototype);
    Object.assign(s, this);
    s.blocks = [...this.blocks]; s.placed = [...this.placed]; s.cocks = new Map(this.cocks);
    s.balls = this.balls.map(e => ({ ...e })); s.goals = this.goals.map(l => ({ ...l }));
    return s;
  }
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.level.map[y][x]; }
  blockAt(x, y) { return this.blocks.find(b => b.x === x && b.y === y); }
  // Plain floor with nothing built into it.
  isFloor(x, y) {
    const k = key(x, y);
    return this.tile(x, y) === '.' && !this.starts.has(k) && !this.wells.has(k) && !this.dyes.has(k)
      && !this.goals.some(l => l.x === x && l.y === y);
  }
  isFree(x, y) {
    return this.isFloor(x, y) && !this.blockAt(x, y)
      && !this.balls.some(e => e.state === 'run' && ((e.x === x && e.y === y) || (e.tx === x && e.ty === y)));
  }
  get used() { return this.blocks.length + this.spent; }
  put(b) { this.blocks.push(b); this.placed.push(b); }
  remove(x, y) {
    const b = this.blockAt(x, y);
    if (!b) return null;
    this.blocks = this.blocks.filter(o => o !== b); this.placed = this.placed.filter(o => o !== b);
    return b;
  }
  // Tap a triangle to fill it with a block. Tap a block anywhere to remove it.
  // phase is how far the balls are through the current step, from 0 to 1.
  tap(x, y, rot = halves(x, y)[0], phase = 0) {
    if (this.remove(x, y)) {
      if (phase <= EDGE) for (const e of this.balls) if (e.state === 'run' && e.bump && e.tx === x && e.ty === y) this.aim(e);
      return 'removed';
    }
    return this.place(x, y, rot, phase);
  }
  // A block can go on a tile a ball is already in. If the ball came in through one of the
  // block's open sides it turns; if it came in through a solid side, nothing happens.
  place(x, y, rot, phase) {
    if (!this.isFloor(x, y) || this.blockAt(x, y)) return null;
    const open = SIDES[rot], bounce = [], caught = [];
    if (this.status === 'running') for (const e of this.balls) {
      if (e.state !== 'run') continue;
      if (e.tx === x && e.ty === y) { // on its way in
        if (e.bump) return null;
        if (!open.includes(opposite(e.dir))) { if (phase > EDGE) return null; bounce.push(e); }
      } else if (e.x === x && e.y === y) {
        if (e.bump) { if (!open.includes(e.dir)) return null; } // will come back in from the side it is hitting
        else if (phase <= .5) { if (!open.includes(e.from)) return null; caught.push(e); } // past the middle, not yet out
      }
    }
    this.put({ x, y, rot });
    for (const e of bounce) e.bump = true;
    if (!caught.length) return 'placed';
    const e = caught[0];
    const left = this.goals[e.goal];
    e.dir = open.find(d => d !== e.from);
    this.use(this.blockAt(x, y)); this.aim(e);
    // The goal it was about to enter is free again for a ball right beside it.
    if (left) { left.full = false; for (const o of this.balls) if (o !== e && o.state === 'run' && o.tx === left.x && o.ty === left.y) this.aim(o); }
    return 'caught';
  }
  use(b) { this.blocks = this.blocks.filter(o => o !== b); this.spent++; }
  clear() { this.placed = []; this.reset(); }
  depart() {
    this.status = 'running';
    for (const e of this.balls) if (e.state === 'run') this.aim(e);
  }
  // Works out where a ball is heading from the middle of its tile, and whether it will bounce.
  aim(e) {
    const [dx, dy] = DIRS[e.dir];
    e.tx = e.x + dx; e.ty = e.y + dy; e.bump = false; e.goal = -1;
    const li = this.goals.findIndex(l => l.x === e.tx && l.y === e.ty), b = this.blockAt(e.tx, e.ty);
    if (li >= 0) {
      const l = this.goals[li];
      const fits = (!l.color || l.color === e.color) && l.open === opposite(e.dir);
      if (fits && !l.full) { l.full = true; e.goal = li; }
      // A sinking goal lets balls across once it is down, and also a ball that came in alongside the one it took.
      else e.bump = !(l.sinks && (l.shut || (fits && l.full)));
    } else if (b) {
      if (!SIDES[b.rot].includes(opposite(e.dir))) e.bump = true; // solid side
    } else {
      const t = this.tile(e.tx, e.ty);
      e.bump = t === '#' || (CORNERS.includes(t) && !SIDES[t].includes(opposite(e.dir)));
    }
  }
  arrive() {
    const events = [];
    this.steps++;
    this.balls.forEach((e, i) => {
      if (e.state !== 'run') return;
      const at = { ball: i, x: e.tx, y: e.ty };
      if (e.bump) {
        const side = e.dir, hit = this.blockAt(e.tx, e.ty), here = this.blockAt(e.x, e.y), t = this.tile(e.x, e.y);
        e.dir = opposite(side); e.from = side; e.tx = e.x; e.ty = e.y; e.bump = false;
        if (hit) { this.use(hit); events.push({ type: 'crack', ...at }); } // a solid side reflects the ball, and the block is spent
        else events.push({ type: 'bump', ...at });
        // Back in the middle of its tile: a turn there sends it round again, out of the other side.
        const back = { ball: i, x: e.x, y: e.y };
        if (CORNERS.includes(t)) { e.dir = SIDES[t].find(d => d !== side); events.push({ type: 'corner', ...back }); }
        else if (here && SIDES[here.rot].includes(side)) { e.dir = SIDES[here.rot].find(d => d !== side); this.use(here); events.push({ type: 'turn', ...back }); }
        return;
      }
      e.from = opposite(e.dir);
      e.x = e.tx; e.y = e.ty;
      if (e.goal >= 0) { e.state = 'home'; this.goals[e.goal].shut = true; events.push({ type: 'home', goal: e.goal, ...at }); return; }
      if (this.gem && this.gem[0] === e.x && this.gem[1] === e.y) { this.gem = null; events.push({ type: 'gem', ...at }); }
      const b = this.blockAt(e.x, e.y);
      if (b) {
        const [p, q] = SIDES[b.rot], from = opposite(e.dir);
        e.dir = from === p ? q : p; this.use(b); events.push({ type: 'turn', ...at }); return;
      }
      const k = key(e.x, e.y), t = this.tile(e.x, e.y);
      if (CORNERS.includes(t)) { e.dir = SIDES[t].find(d => d !== opposite(e.dir)); events.push({ type: 'corner', ...at }); } // stays put
      else if (ARROWS[t]) { if (e.dir !== ARROWS[t]) events.push({ type: 'arrow', ...at }); e.dir = ARROWS[t]; }
      else if (t === '*') { // weathercock: right, then left, then right...
        const n = this.cocks.get(k) || 0;
        e.dir = turn(e.dir, n % 2 ? -1 : 1); this.cocks.set(k, n + 1); events.push({ type: 'cock', ...at });
      } else if (t === '~') { e.state = 'out'; events.push({ type: 'sunk', ...at }); }
      else if (this.dyes.has(k)) { const c = this.dyes.get(k); if (c !== e.color) events.push({ type: 'dye', ...at }); e.color = c; }
      else if (this.wells.has(k)) { [e.x, e.y] = this.wells.get(k); e.tx = e.x; e.ty = e.y; events.push({ type: 'well', ...at }); }
    });
    for (const l of this.goals) if (l.turn && !l.full && this.steps % l.turn === 0) l.open = turn(l.open, 1);
    if (this.balls.every(e => e.state === 'home')) this.status = 'won';
    else if (this.balls.some(e => e.state === 'out')) this.status = 'sunk';
    else if (this.steps >= this.level.time) this.status = 'late';
    return events;
  }
}
