import levelsSaved from './levels/levels.json';
import known from './levels/extras.json';
import pool from './levels/pool.json';
import { Sim, validate, halves, opposite } from './sim.js';
import { hash } from './extras.js';
import { View } from './view.js';
import { Save, STAR, day, dayNumber, popcount } from './save.js';
import { WORLDS, find } from './items.js';
import { play, music, setVolume, wake, probe } from './sound.js';
import * as ui from './ui.js';
import { Track } from './track.js';

// The level designer's Play test opens the game with one unsaved level.
const DEV = import.meta.env.DEV;
const draft = new URLSearchParams(location.search).has('draft') && JSON.parse(localStorage.getItem('emberway.draft') || 'null');
const levels = draft ? [draft] : levelsSaved;
const STEP = .42; // seconds per tile
const RUSH = { time: 60, bonus: 7, lose: 4 };
const HINT = 15;
const $ = s => document.querySelector(s);
const canvas = $('#scene');
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', 'Game board. Arrow keys move the cursor, Enter sets a block in the upper triangle or removes one, Shift+Enter uses the lower triangle, Space restarts the level.');
$('#ui').innerHTML = ui.shell;

const save = new Save(); save.names = new Set(levels.map(l => l.name));
const view = new View(canvas);
view.wear = save.d.equip; setVolume(save.d.set);
let mode = 'home', index = 0, sim, par = 0, phase = 0, moving = false, cursor = null, timers = [];
let chain = 0, bestChain = 0, fast = false, frozen = false, thinking = false, coach = null, idle = 0;
let rush = null;
const track = new Track({ url: draft || DEV ? '' : import.meta.env.VITE_STATS_URL, build: import.meta.env.VITE_BUILD, touch: matchMedia('(pointer: coarse)').matches, refuse: !!navigator.globalPrivacyControl || navigator.doNotTrack === '1' });
track.watch();

// ---- helpers
const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };
const buzz = ms => { if (save.d.set.buzz && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); };
const showing = () => !$('#modal').hidden;
const nextUp = () => { const i = levels.findIndex(l => !save.d.stars[l.name]); return i < 0 ? levels.length - 1 : i; };
const worldOf = i => Math.floor(i / 10) % WORLDS.length;
function card(html, wide) { const c = $('#card'); c.className = 'card' + (wide ? ' wide' : ''); c.innerHTML = html; c.scrollTop = 0; $('#modal').hidden = false; ui.paintSwatches(c); (c.querySelector('.go') || c.querySelector('button'))?.focus({ preventScroll: true }); }
function close() { $('#modal').hidden = true; if (mode === 'home') front(); }
const waiting = []; let toasting = false;
function toast(list) { waiting.push(...list); if (!toasting) nextToast(); }
function nextToast() { // one at a time, so they never pile up over a card
  const t = waiting.shift(); toasting = !!t; if (!t) return;
  setTimeout(() => {
    const e = document.createElement('div'); e.className = 'toast'; e.innerHTML = `${ui.icon.cup}<div><small>${t.kind}</small><b>${ui.esc(t.name)}</b></div>${t.coins ? ui.coins('+' + t.coins) : ''}`;
    $('#toasts').append(e); play('unlock'); setTimeout(() => { e.remove(); nextToast(); }, waiting.length ? 1500 : 2600); hud();
  }, 300);
}
const count = (...a) => { if (!draft) toast(save.count(...a)); }; // play tests earn nothing
function pop(x, y, text, cls = '') {
  const [l, t] = view.screen(x, y, .9), e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; e.style.left = l + 'px'; e.style.top = t + 'px';
  $('#pops').append(e); setTimeout(() => e.remove(), 900);
}
function say(html) { const s = $('#say'); if (s.innerHTML === html) return; s.innerHTML = html; s.classList.remove('in'); void s.offsetWidth; s.classList.toggle('in', !!html); }
// Leaves room for whatever is above and below the board on this screen.
function fit() {
  const low = mode === 'home' ? $('#panel') : $('#deck'), H = innerHeight, top = mode === 'home' ? 76 : 88;
  if (innerHeight <= 480 && innerWidth > innerHeight) view.pad = [mode === 'home' ? 64 : 82, 8, 0, innerWidth - low.getBoundingClientRect().left + 4]; // a phone on its side: controls beside the board
  else if (low) view.pad = [top, Math.min(H * .62, H - low.getBoundingClientRect().top + 10)];
  view.resize();
}
function dress(w) {
  const t = WORLDS[w], s = document.documentElement.style;
  for (const [k, v] of Object.entries({ bg: t.bg, ink: t.ink, soft: t.soft, line: t.line, tile: t.tiles[0], block: blockColors()[0] })) s.setProperty('--' + k, v);
  document.querySelector('meta[name=theme-color]').content = t.bg; return t;
}

// ---- full screen
const tell = matchMedia('(display-mode: fullscreen), (display-mode: standalone)');
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement || tell.matches || navigator.standalone);
const root = document.documentElement, goFull = root.requestFullscreen || root.webkitRequestFullscreen;
const BONUS = .5; // extra coins for playing full screen
const extra = n => isFull() ? Math.round(n * BONUS) : 0;
async function full() {
  if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  if (isFull()) return; // opened from the home screen, so already as large as it gets
  try { if (!goFull) throw 0; await goFull.call(root, { navigationUI: 'hide' }); }
  catch { if (goFull && matchMedia('(hover: hover)').matches) toast([{ kind: 'Full screen', name: 'The browser said no. Try F11', coins: 0 }]); else card(ui.install()); } // some phones only allow it for a page added to the home screen
}
function fullChanged() {
  const on = isFull(); root.classList.toggle('full', on); for (const b of document.querySelectorAll('.fs')) { b.innerHTML = on ? ui.icon.shrink : ui.icon.grow; b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); }
  if (on && !save.d.seen.full) { save.d.seen.full = 1; save.pay(50); save.write(); toast([{ kind: 'Welcome to full screen', name: 'Every win pays half as much again', coins: 50 }]); }
  if (mode === 'home' && !showing() && sim) front(); else hud(); fit(); awake();
}
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, fullChanged);
tell.addEventListener?.('change', fullChanged);
// Keeps a phone from dimming while a ball is rolling.
let lock = null;
async function awake() { try { if (document.hidden || mode === 'home') { await lock?.release(); lock = null; } else if (!lock) { lock = await navigator.wakeLock?.request('screen') || null; lock?.addEventListener('release', () => { lock = null; }); } } catch { lock = null; } }
document.addEventListener('visibilitychange', awake);

// ---- starting things
const jobs = new Map(); let jobId = 0;
const worker = new Worker(new URL('./coach.worker.js', import.meta.url), { type: 'module' });
worker.onmessage = ({ data }) => { jobs.get(data.id)?.(data); jobs.delete(data.id); };
const ask = m => new Promise(ok => { const id = ++jobId; jobs.set(id, ok); worker.postMessage({ id, ...m }); });

function open(level, theme, intro) {
  stopTimers(); moving = false; phase = 0; chain = bestChain = 0; frozen = thinking = false; coach = null; cursor = null; idle = 0;
  sim = new Sim(level); view.load(sim, theme, intro); sim.depart(); moving = true;
}
function run(level, theme, { title, sub, intro = true }) {
  $('#front').hidden = true; $('#hud').hidden = false; $('#modal').hidden = true;
  open(level, theme, intro);
  $('#title').textContent = title; $('#count').textContent = sub; $('#hud').classList.toggle('rushing', mode === 'rush');
  say(level.hint ? ui.esc(level.hint) : ''); hud(); fit(); awake();
}
function load(i, again) {
  index = Math.max(0, Math.min(levels.length - 1, i || 0)); mode = 'level'; rush = null;
  const level = levels[index], errs = validate(level);
  history.replaceState(null, '', location.search + '#' + (index + 1));
  if (errs.length) { front(); return card(`<h1>Level ${index + 1} has a problem</h1><p>${errs.map(ui.esc).join('<br>')}</p><div class="row"><button data-do="close">Back</button></div>`); }
  const x = known[hash(level)], w = worldOf(index), won = save.d.stars[level.name];
  par = x?.par || 0; music(w, 1); track.start('level', level.name, index + 1);
  run({ ...level, gem: level.gem || (index === 0 && !won ? null : x?.gem) }, dress(w), { title: level.name, sub: draft ? 'Play test' : `Level ${index + 1} of ${levels.length}`, intro: !again });
  if (!x) { // changed in the designer since the last build: work it out now
    const mine = sim;
    ask({ level }).then(r => { if (sim !== mine) return; par = r.par; if (r.gem && !sim.level.gem && !draft) { sim.level = { ...sim.level, gem: r.gem }; sim.gem = r.gem; view.gem = view.gemModel(...r.gem); } hud(); });
  }
  if (draft) return;
  if (index < 2 && !won) teach();
  else if (index >= 1 && !save.d.seen.gem && sim.gem) { save.d.seen.gem = 1; save.write(); say(`${level.hint ? ui.esc(level.hint) + ' ' : ''}<i class="gemicon">${ui.icon.gem}</i>Roll a ball through the purple gem for an extra star. One run can win all three.`); }
  else if ((save.d.fails[level.name] || 0) >= 2) say('Stuck? Hints are free on this level now.');
}
const dailyLevel = () => pool.daily[dayNumber(day()) % pool.daily.length];
function daily(again) {
  mode = 'daily'; rush = null; const l = dailyLevel(), n = dayNumber(day()); par = l.par; history.replaceState(null, '', location.pathname); music(n % 5, 1); track.start('daily', day());
  run(l, dress(n % 5), { title: 'Daily puzzle', sub: new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), intro: again !== true });
}
const SPIN = { '^': 'v', v: '^', '<': '>', '>': '<', 0: '2', 1: '3', 2: '0', 3: '1' };
function spin(l) { // a half turn gives every Rush board a second life
  const H = l.map.length - 1, W = l.map[0].length - 1, at = p => [W - p[0], H - p[1]];
  return { ...l, map: [...l.map].reverse().map(r => [...r].reverse().map(c => SPIN[c] || c).join('')), balls: l.balls.map(b => ({ ...b, at: at(b.at), dir: opposite(b.dir) })), goals: l.goals.map(g => ({ ...g, at: at(g.at), open: opposite(g.open) })),
    ...(l.wells && { wells: l.wells.map(p => p.map(at)) }), ...(l.dyes && { dyes: l.dyes.map(d => ({ ...d, at: at(d.at) })) }) };
}
function startRush() {
  mode = 'rush'; history.replaceState(null, '', location.pathname); rush = { left: RUSH.time, cleared: 0, score: 0, used: new Set(), top: 0, tick: 11 }; music('rush', 1); track.start('rush', ''); rushBoard();
  say('Clear as many boards as you can. Each one adds time.');
}
function rushBoard() {
  const tier = rush.cleared < 4 ? 0 : rush.cleared < 10 ? 1 : 2;
  let free = pool.rush.filter(l => l.tier === tier && !rush.used.has(l)); if (!free.length) { rush.used.clear(); free = pool.rush.filter(l => l.tier === tier); }
  const l = free[Math.random() * free.length | 0]; rush.used.add(l); par = l.par;
  run(Math.random() < .5 ? spin(l) : l, dress(Math.floor(rush.cleared / 3) % 5), { title: 'Rush', sub: `${rush.cleared} cleared` });
}
// Behind the home screen: an empty tray with balls rolling in it, wearing the chosen looks. No levels and no solutions.
function front() {
  track.end('left'); mode = 'home'; rush = null; index = nextUp(); history.replaceState(null, '', location.pathname);
  $('#hud').hidden = true; $('#modal').hidden = true; const w = worldOf(index); music(w, 0);
  $('#front').innerHTML = ui.front(save, levels, index, isFull()); $('#front').hidden = false; idleTray(w);
}
function idleTray(w = worldOf(index)) {
  const tall = innerWidth < innerHeight, W = tall ? 5 : 7, H = tall ? 5 : 4;
  open({ name: '', map: Array(H).fill('.'.repeat(W)), goals: [], time: Infinity, balls: [{ at: [1, 1], dir: 'R' }, { at: [W - 2, H - 1], dir: 'U', color: 'azure' }, { at: [0, H - 1], dir: 'R', color: 'rose' }] }, dress(w), true); fit();
}
const restart = () => { if (mode === 'level' || mode === 'daily') track.end('restart'); if (mode === 'level') { load(index, true); } else if (mode === 'daily') daily(true); else if (mode === 'rush' && moving) { const l = sim.level, s = $('#count').textContent; run(l, view.theme, { title: 'Rush', sub: s, intro: false }); } };

// ---- teaching and hints
async function teach() {
  const mine = sim; coach = { stage: 0 };
  say(index === 0 ? 'Get the ball into the goal. <b>Tap the beating triangle</b> to set a block.' : 'Goals open on one side. <b>Set this block</b>, then find the last turn yourself.');
  const r = await ask({ sim }); if (sim !== mine || !r.block || !coach) return;
  coach.block = r.block; view.setGhost(r.block); play('hint');
}
function coached(x, y) { // after a tap on the board
  if (!coach?.block) return;
  view.setGhost(null); frozen = false; const hit = coach.block.x === x && coach.block.y === y; coach = hit ? { stage: 1 } : null;
  if (hit) say(index === 0 ? 'Now watch the corner.' : 'Good. The ball still needs <b>one more turn</b>. Tap a block to take it back.');
}
const hintCost = () => mode === 'level' && (save.d.fails[levels[index].name] || 0) >= 2 ? 0 : (save.d.seen.hints || 0) < 3 ? 0 : HINT;
async function hint() {
  if (mode === 'rush') return skip();
  if (thinking || !moving || sim.status !== 'running' || showing() || frozen) return;
  const cost = hintCost(); if (save.d.coins < cost) { play('no'); return say(`A hint costs ${HINT} coins. Win levels and daily goals to earn more.`); }
  thinking = true; const mine = sim, r = await ask({ sim }); if (sim !== mine) return; thinking = false;
  if (r.done) return say('You already have it. Just watch.');
  if (!r.block) { play('no'); return say('There is no short way to win from here. Restart and try a new route.'); }
  track.hint(); if (cost) save.spend(cost); else if ((save.d.fails[sim.level.name] || 0) < 2) { save.d.seen.hints = (save.d.seen.hints || 0) + 1; save.write(); }
  if (r.cleared) { for (const b of [...sim.blocks]) sim.tap(b.x, b.y, undefined, phase); view.catchUp = true; view.sync(); }
  coach = { stage: 9, block: r.block }; view.setGhost(r.block); frozen = true; play('hint'); hud();
  say(r.cleared ? 'I cleared your blocks to make this work. Time waits: <b>tap the triangle</b>.' : 'Time waits: <b>tap the triangle</b>.');
}
function skip() { if (!moving || sim.status !== 'running') return; rush.left -= RUSH.lose; pop(sim.w / 2 - .5, 0, `-${RUSH.lose}s`, 'bad'); play('no'); if (rush.left > 0) rushBoard(); }

// ---- playing
function hud() {
  $('#purse b').textContent = save.d.coins;
  const cost = hintCost();
  $('#help').innerHTML = rush ? `${ui.icon.skip}<span>Skip, ${RUSH.lose}s</span>` : `${ui.icon.hint}<span>Hint${cost ? ` ${ui.icon.coin}${cost}` : ' free'}</span>`;
  $('#fast').setAttribute('aria-pressed', fast);
  if (!sim) return;
  if (rush) { $('#aims').innerHTML = `<span class="aim"><b>${rush.score}</b> points</span><span class="aim">Best <b>${save.d.stats.rushScore || 0}</b></span>`; return; }
  const over = par && sim.used > par, g = sim.level.gem;
  $('#aims').innerHTML = `<span class="aim ${over ? 'miss' : ''}">${ui.icon.block}<b>${sim.used}</b>${par ? ` of ${par}` : ' used'}</span>${g ? `<span class="aim gem ${sim.gem ? '' : 'got'}">${ui.icon.gem}${sim.gem ? 'Gem' : 'Got it'}</span>` : ''}`;
}
function link(ev) { // turns, tiles, gems and goals in a row without a knock
  chain++; if (chain > bestChain) bestChain = chain;
  if (chain >= 3 && ev.type !== 'home') pop(ev.x, ev.y, `×${chain}`, chain >= 8 ? 'hot' : '');
}
function tap(cell) {
  wake();
  if (!cell || mode === 'home' || showing() || sim.status !== 'running') return;
  if (thinking) return;
  let [x, y, rot] = cell; const aimed = coach?.block, onAim = aimed && !sim.blockAt(x, y) && Math.max(Math.abs(aimed.x - x), Math.abs(aimed.y - y)) <= (frozen ? 1 : 0);
  if (onAim) ({ x, y, rot } = aimed); // a near miss still counts while being shown where to tap
  const r = sim.tap(x, y, rot, phase);
  if (!r) { if (frozen) { frozen = false; view.setGhost(null); coach = null; } return; }
  idle = 0; view.catchUp = true; view.sync(); buzz(8);
  if (r === 'caught') { link({ x, y }); view.burst(x, y, blockColors(), 16); play('caught', chain); view.shake(.05); count('caught'); count('turns'); } else play(r);
  coached(x, y); hud();
}
const blockColors = () => find('block', view.wear.block).colors;
function lift(cell) { if (cell && mode !== 'home' && !thinking && !showing() && sim.status === 'running' && sim.blockAt(...cell)) { sim.tap(cell[0], cell[1], undefined, phase); view.catchUp = true; play('removed'); view.sync(); hud(); } }
const TINT = { sunk: '#2f7fb8', gem: ['#8b4fe0', '#c9a8ff', '#ffffff'], dye: '#ffffff', well: '#6b7a74', corner: '#a9b0a8' };
function happened(ev) {
  const quiet = mode === 'home';
  if (['turn', 'corner', 'arrow', 'cock', 'well', 'dye', 'gem', 'home'].includes(ev.type)) link(quiet ? { ...ev, type: 'home' } : ev); else if (ev.type === 'bump' || ev.type === 'crack') chain = 0;
  const c = ev.type === 'turn' || ev.type === 'crack' ? blockColors() : ev.type === 'home' ? ['#f2a02c', '#ffffff', '#e8694a'] : TINT[ev.type];
  if (c) view.burst(ev.x, ev.y, c, { home: 30, gem: 26, sunk: 26, turn: 18, crack: 16 }[ev.type] || 7, ev.type === 'home' ? 1.25 : 1);
  if (quiet) return;
  play(ev.type, chain);
  view.shake({ crack: .07, bump: .025, home: .06, sunk: .08, turn: .02 }[ev.type] || 0);
  if (ev.type === 'home') buzz(25); else if (ev.type === 'gem') { pop(ev.x, ev.y, 'Gem!', 'gem'); buzz(15); } else if (ev.type === 'crack') buzz(12);
  if (ev.type === 'turn') count('turns');
  if (coach?.stage === 1 && ev.type === 'turn') { if (index === 0) say('It turned! A block works once, then it is gone.'); coach = null; }
}
function finish() {
  moving = false; view.setGhost(null); hud(); const won = sim.status === 'won';
  if (mode === 'rush') return rushStep(won);
  play(won ? 'won' : sim.status === 'late' ? 'late' : 'none'); music(mode === 'daily' ? dayNumber(day()) % 5 : worldOf(index), 0);
  if (!won) { track.end(sim.status, { blocks: sim.used }); return lost(); }
  view.confetti(); view.zoomTo = 0; count('wins'); count('chain', bestChain, true);
  const gem = !sim.level.gem || !sim.gem, now = STAR.win | (!par || sim.used <= par ? STAR.par : 0) | (gem ? STAR.gem : 0);
  if (sim.level.gem && !sim.gem) count('gems'); if (now & STAR.par) count('parWins');
  track.end('won', { blocks: sim.used, stars: popcount(now) });
  const before = save.stars; let o;
  if (draft) o = { save, r: { now, mask: now, coins: 0 }, title: 'Play test won', again: true };
  else if (mode === 'daily') {
    const d = save.daily(); if (d) { const more = extra(d.coins); save.pay(more); d.coins += more; d.more = more; count('daily'); count('streak', d.streak, true); }
    o = { save, r: { now, mask: now, coins: d?.coins || 0, more: d?.more }, title: d ? 'Daily puzzle done' : 'Solved again', extra: `<p class="streak">${ui.icon.day}<b>${save.streak()} day streak</b><small>A new puzzle comes tomorrow. You can miss one day.</small></p>`, last: true };
  } else {
    const r = { ...save.win(sim.level.name, now), now }; if (r.fresh) count('newStars', popcount(r.fresh)); if (r.perfect) count('perfect');
    const from = Math.floor(index / 10) * 10, part = levels.slice(from, from + 10), whole = r.first && part.length === 10 && part.every(l => save.d.stars[l.name]);
    const more = extra(r.coins); if (more) { save.pay(more); r.coins += more; r.more = more; save.write(); }
    if (whole) { save.pay(100); r.coins += 100; save.write(); } // a whole world finished
    const next = WORLDS[(worldOf(index) + 1) % WORLDS.length].name;
    o = { save, r, extra: whole ? `<p class="streak">${ui.icon.cup}<b>${WORLDS[worldOf(index)].name} complete</b><small>100 coins extra.${index < levels.length - 1 ? ` ${next} is next.` : ' That was every world. Now go for all the stars.'}</small></p>` : '', last: index === levels.length - 1, title: now === 7 ? ['Perfect', 'Flawless', 'Beautiful'][index % 3] : ['All home', 'Nicely done', 'Got it'][index % 3] };
  }
  later(() => { card(ui.won({ ...o, sim, par, before, full: isFull(), chain: bestChain })); reveal(o.r, before); }, 1050);
}
// Stars land one at a time, then the coins count up and the bar fills.
function reveal(r) {
  const c = $('#card'), got = [...c.querySelectorAll('.big > div')]; let t = 120, n = 0;
  got.forEach(e => { if (e.classList.contains('got')) { const k = n++; later(() => { e.classList.add('in'); play('star', k); buzz(12); }, t); t += 260; } else e.classList.add('in'); });
  later(() => { const g = $('#gain'); if (!g) return; const to = +g.dataset.n, t0 = performance.now(); let shown = 0;
    const step = () => { if (!g.isConnected) return; const v = Math.round(to * Math.min(1, (performance.now() - t0) / 500)); if (v > shown) { if ((v - shown) && v % 3 === 0) play('coin', v); shown = v; } g.textContent = '+' + v; if (v < to) requestAnimationFrame(step); }; step(); hud(); }, t);
  later(() => { c.querySelectorAll('u[data-to]').forEach(u => { u.style.width = u.dataset.to + '%'; }); if (r.unlocked?.length) { play('unlock'); c.querySelectorAll('.unlock').forEach(u => u.classList.add('in')); } }, t + 250);
}
function lost() {
  const name = sim.level.name; if (mode === 'level') { save.d.fails[name] = (save.d.fails[name] || 0) + 1; save.write(); }
  const home = sim.balls.filter(b => b.state === 'home').length, n = sim.balls.length, sunk = sim.status === 'sunk';
  const near = home ? `${home} of ${n} balls made it. So close.` : sunk ? 'A ball rolled into the water.' : 'No ball reached a goal in time.';
  later(() => card(`<h1>${sunk ? 'Splash' : 'Out of time'}</h1><p>${near}</p><div class="row"><button class="go" data-do="restart">Try again</button><button data-do="retryhint">${ui.icon.hint}Try with a hint${hintCost() ? ` ${ui.icon.coin}${HINT}` : ''}</button>${mode === 'level' && index < levels.length - 1 && save.open(levels, index + 1) ? '<button data-do="next">Skip for now</button>' : ''}</div>`), 750);
}
function rushStep(won) {
  if (!won) { rush.left -= RUSH.lose; pop(sim.w / 2 - .5, sim.h / 2, `-${RUSH.lose}s`, 'bad'); play(sim.status === 'late' ? 'late' : 'none'); return later(rushBoard, 420); }
  const bonus = Math.max(3, RUSH.bonus - Math.floor(rush.cleared / 5)), quick = Math.max(0, 20 - sim.steps) * 5, // less time back the further you get
    pts = 100 + bestChain * 10 + quick; rush.cleared++; rush.score += pts; rush.top = Math.max(rush.top, bestChain);
  rush.left = Math.min(RUSH.time, rush.left + bonus); play('won'); const b = sim.balls[0]; pop(b.x, b.y, `+${pts}  +${bonus}s`, 'hot'); count('rushClears'); hud(); later(rushBoard, 480);
}
function rushOver() {
  track.end('done', { score: rush.cleared });
  moving = false; stopTimers(); play('late'); music('rush', 0); const r = rush, old = save.d.stats.rushScore || 0, best = r.score > old && r.score > 0, won = r.cleared * 4 + (best ? 20 : 0), more = extra(won), coins = won + more;
  if (best) save.d.stats.rushScore = r.score; save.pay(coins); count('rush', r.cleared, true); if (r.top) count('chain', r.top, true); save.d.stats.rushRuns++; save.write();
  if (best) view.confetti(); mode = 'rushover';
  later(() => { card(`<h1>${best ? 'New best' : 'Time'}</h1><div class="score">${r.score}<small>points</small></div><p class="sum"><span>${r.cleared} ${r.cleared === 1 ? 'board' : 'boards'}</span><span>Chain ${r.top}</span><span class="coins">${ui.icon.coin}<b id="gain" data-n="${coins}">+0</b></span></p>${ui.fullNote(more, isFull())}${best ? '' : `<p>${old - r.score} points off your best of ${old}.</p>`}<div class="row"><button class="go" data-do="rush">Go again</button><button data-do="home">Home</button></div>`); reveal({}); if (best) play('unlock'); }, 650);
}

// ---- buttons
const acts = {
  close, full, home: () => draft ? load(0) : front(), restart, next: () => load(index + 1), play: () => load(index), daily: () => daily(), rush: startRush,
  retryhint: () => { restart(); later(hint, 60); },
  levels: () => card(ui.levelList(save, levels, index, DEV), true), awards: () => card(ui.awards(save), true), settings: () => card(ui.settings(save, DEV, track.able ? track.on : null)),
  looks: b => card(ui.looks(save, b?.dataset.tab || 'ball'), true),
  pick: b => { const { kind, id } = b.dataset, had = save.owns(kind, id); if (!had && !save.buy(kind, id)) { play('no'); b.classList.remove('nope'); void b.offsetWidth; return b.classList.add('nope'); } save.wear(kind, id); play(had ? 'placed' : 'unlock'); acts.looks({ dataset: { tab: kind } }); $(`#card [data-id="${id}"]`)?.focus({ preventScroll: true }); },
  wear: b => { save.wear(b.dataset.kind, b.dataset.id); play('unlock'); b.textContent = 'Wearing'; b.disabled = true; },
  wipe: b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to erase'; return; } for (const k of ['emberway.save', 'emberway.done', 'emberway.muted']) localStorage.removeItem(k); location.replace(location.pathname); },
};
$('#ui').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; wake();
  if (b.dataset.level) { play('press'); return load(+b.dataset.level); }
  const f = acts[b.dataset.do]; if (!f) return; if (!['pick', 'wear'].includes(b.dataset.do)) play('press'); f(b);
});
$('#card').addEventListener('input', e => {
  const k = e.target.dataset.set; if (!k) return;
  if (k === 'share') return track.allow(e.target.checked);
  if (k === 'all') save.d.all = e.target.checked; else save.d.set[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
  setVolume({ music: save.d.set.music, sfx: save.d.set.sfx }); if (k === 'sfx') play('tick'); save.write();
});
$('#full').onclick = e => { e.currentTarget.blur(); play('press'); full(); };
$('#home').onclick = () => { play('press'); draft ? load(0) : front(); };
$('#go').onclick = e => { e.currentTarget.blur(); play('press'); restart(); };
$('#help').onclick = e => { e.currentTarget.blur(); hint(); };
$('#fast').onclick = e => { e.currentTarget.blur(); play('press'); fast = !fast; hud(); };
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const c = mode !== 'home' && view.pick(e.clientX, e.clientY); view.setHover(c && (sim.blockAt(...c) || sim.isFloor(...c)) ? c : null); } });
let touch = false; addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; }, true);
canvas.addEventListener('contextmenu', e => { e.preventDefault(); if (!touch) lift( // a long press is not a right click
  view.pick(e.clientX, e.clientY)); });
canvas.addEventListener('pointerleave', () => view.setHover(null));
canvas.addEventListener('pointerdown', e => { if (e.button === 0) tap(view.pick(e.clientX, e.clientY)); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (showing()) { if (e.key === 'Escape' && $('#card [data-do=close]')) close(); return; }
  if (mode === 'home' || (e.target.closest?.('button') && [' ', 'Enter'].includes(e.key))) return;
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (d) {
    const c = cursor || [sim.w >> 1, sim.h >> 1];
    cursor = [Math.min(sim.w - 1, Math.max(0, c[0] + d[0])), Math.min(sim.h - 1, Math.max(0, c[1] + d[1]))];
    view.setHover(cursor);
  } else if (e.key === 'Enter') { if (cursor) tap([...cursor, halves(...cursor)[e.shiftKey ? 1 : 0]]); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && cursor) lift(cursor);
  else if (e.key === ' ' || e.key === 'r') restart();
  else if (e.key === 'f') { fast = !fast; hud(); }
  else if (e.key === 'h') hint();
  else if (e.key === 'g') full();
  else if (e.key === 'Escape') front();
  else if (e.key === 'm') { const on = save.d.set.music + save.d.set.sfx > 0; Object.assign(save.d.set, on ? { music: 0, sfx: 0 } : { music: .5, sfx: .8 }); setVolume(save.d.set); save.write(); }
  else return;
  e.preventDefault();
});
addEventListener('resize', fit);
function route() {
  const n = parseInt(location.hash.slice(1));
  if (draft) return load(0);
  if (n >= 1 && n <= levels.length && (DEV || save.open(levels, n - 1))) load(n - 1); else front();
}
addEventListener('hashchange', route);

// ---- the clock
let last = performance.now();
function frame(now) {
  if (!document.hidden && now > last) view.pace(now - last);
  const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
  const live = moving && (mode === 'home' || !showing()) && !frozen && !thinking;
  if (live) {
    const left = sim.balls.filter(e => e.state === 'run'), closing = mode !== 'rush' && mode !== 'home' && left.length && left.every(e => e.goal >= 0);
    view.zoomTo = closing ? 1 : 0; // the last roll home is slow and close
    const rate = closing ? .5 : (mode === 'rush' ? 1.25 : mode === 'home' ? .8 : 1) * (fast && mode !== 'home' ? 2.4 : 1);
    if (coach?.block && !frozen && coach.stage === 0 && left.some(e => Math.abs(e.tx - coach.block.x) + Math.abs(e.ty - coach.block.y) <= 1)) { frozen = true; say('The ball waits for you this once. <b>Tap the beating triangle.</b>'); }
    phase += dt / STEP * rate;
    if (phase >= 1) {
      phase -= 1;
      const evs = sim.arrive(); view.sync(); evs.forEach(happened); hud();
      if (sim.status === 'running') sim.depart(); else finish();
    }
    if (mode === 'rush' && rush && moving) {
      rush.left -= dt; const s = Math.ceil(rush.left); if (s < rush.tick && s <= 10 && s > 0) play('tick'); rush.tick = s; music('rush', rush.left < 15 ? 2 : 1); if (rush.left <= 0) rushOver();
    } else if (mode === 'level' || mode === 'daily') { const w = mode === 'daily' ? dayNumber(day()) % 5 : worldOf(index); if (moving) music(w, sim.steps > sim.level.time * .75 ? 2 : 1);
      idle += dt; if (idle > 22 && !coach && moving && !fast) { idle = -40; const h = $('#help'); h.classList.remove('nudge'); void h.offsetWidth; h.classList.add('nudge'); } }
  }
  const part = mode === 'rush' && rush ? rush.left / RUSH.time : 1 - (sim.steps + (sim.status === 'running' ? phase : 0)) / (sim.level.time || 1);
  $('#clock i').style.transform = `scaleX(${Math.max(0, Math.min(1, part))})`; $('#clock').classList.toggle('low', part < .25);
  view.frame(dt, sim.status === 'running' ? phase : 0);
}
route(); fullChanged();
view.r.setAnimationLoop(frame);
if (DEV) window.game = { get sim() { return sim; }, get mode() { return mode; }, get rush() { return rush; }, view, load, front, daily, startRush, save, hint, frame, tap, acts, play, music, probe, get state() { return { phase, moving, frozen, thinking, coach, chain, bestChain, par }; } };
if (import.meta.hot && !draft) import.meta.hot.on('levels-changed', () => location.reload());
