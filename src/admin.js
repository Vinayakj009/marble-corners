import { Sim, validate, turn } from './sim.js';
import { View, HUES } from './view.js';
import { blank, put, putWells, resize, problems } from './edit.js';

const $ = s => document.querySelector(s);
const TOOLS = { stone: 'Stone', water: 'Water', arrow: 'Arrow', corner: 'Stone turn', cock: 'Weathercock', ball: 'Ball', goal: 'Goal', dye: 'Dye pot', well: 'Well pair', erase: 'Erase' };
const TIPS = {
  stone: 'Click or drag to place stone cubes.', water: 'Click or drag to place water.', erase: 'Click or drag to clear squares. Right-click also erases with any tool.',
  arrow: 'Click to place. Click it again to turn it.', corner: 'A fixed corner block. Click it again to turn it.', cock: 'Turns the first ball right, the next left, and so on.',
  ball: 'The white pointer shows which way the ball starts. Click it again to turn it.', goal: 'The direction is the open side. Click it again to turn it. A full goal either closes and reflects other balls, or sinks and lets them across.',
  dye: 'Recolours any ball that rolls over it.', well: 'Click two squares to link them.' };
const DIR = { U: 'Up', R: 'Right', D: 'Down', L: 'Left' }, COLOR = { '': 'Plain', amber: 'Amber', azure: 'Blue', rose: 'Pink' };
const WORK = 'emberway.designer';

const view = new View($('#scene'), { design: true, pad: [24, 24] });
let levels = [], version, index = 0, sim, tool = 'stone', pending = null, dirty = false, checkId = 0, worker, answer = null;
const opt = { dir: 'R', color: '', turn: 0 }, past = [], future = [];
const level = () => levels[index];

function say(text, bad) { $('#status').textContent = text; $('#status').classList.toggle('bad', !!bad); }
// Every edit goes through here, so undo, the draft copy and the check stay right.
function change(fn, stroke) {
  const before = JSON.stringify({ levels, index });
  fn();
  if (JSON.stringify({ levels, index }) === before) return;
  if (!stroke) past.push(before);
  if (past.length > 200) past.shift();
  future.length = 0; dirty = true; keep(); refresh();
}
function keep() { if (dirty) localStorage.setItem(WORK, JSON.stringify({ version, levels })); else localStorage.removeItem(WORK); }
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify({ levels, index })); ({ levels, index } = JSON.parse(from.pop()));
  dirty = true; pending = null; keep(); refresh();
}
function open(i) { index = Math.max(0, Math.min(levels.length - 1, i)); pending = null; refresh(); }

function refresh() {
  const l = level();
  history.replaceState(null, '', '#' + (index + 1));
  $('#levels').replaceChildren(...levels.map((l, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.textContent = `${i + 1}. ${l.name}`; b.setAttribute('aria-pressed', i === index); b.classList.toggle('bad', validate(l).length > 0);
    b.onclick = () => open(i); li.append(b); return li;
  }));
  $('#levels [aria-pressed=true]').scrollIntoView({ block: 'nearest' });
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  set('#name', l.name); set('#hint', l.hint || ''); set('#w', l.map[0].length); set('#h', l.map.length); set('#time', l.time);
  $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; $('#save').disabled = !dirty;
  $('#up').disabled = index === 0; $('#down').disabled = index === levels.length - 1; $('#delete').disabled = levels.length === 1;
  sim = new Sim(l); view.load(sim);
  if (dirty) say('Unsaved changes');
  check();
}
function check() {
  const errs = validate(level()), id = ++checkId, box = $('#check');
  answer = null; worker?.terminate(); worker = null; $('#play').disabled = errs.length > 0;
  if (errs.length) {
    const ul = document.createElement('ul'); ul.className = 'bad';
    ul.append(...errs.map(e => Object.assign(document.createElement('li'), { textContent: e }))); return box.replaceChildren(ul);
  }
  const p = (text, bad) => Object.assign(document.createElement('p'), { textContent: text, className: bad ? 'bad' : '' });
  box.replaceChildren(p('Looking for a win...'));
  worker = new Worker(new URL('./check.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.id !== checkId) return;
    const r = data.now, n = (c, w) => `${c} ${w}${c === 1 ? '' : 's'}`;
    if (!r || r.unknown) return box.replaceChildren(p(r ? 'The search ran out of time, so this level may or may not be winnable. Play test it.' : 'No win found with up to 4 blocks in the time limit.', true));
    answer = r.blocks;
    const show = Object.assign(document.createElement('button'), { textContent: 'Show a solution', disabled: !r.blocks.length });
    show.onclick = () => { sim = new Sim(level()); answer.forEach(b => sim.put(b)); view.load(sim); };
    const time = Math.ceil((r.steps * 2.2 + 45) / 5) * 5, fit = Object.assign(document.createElement('button'), { textContent: `Set time to ${time}`, disabled: level().time === time });
    fit.onclick = () => change(() => { level().time = time; });
    const row = document.createElement('div'); row.className = 'row'; row.append(show, fit);
    box.replaceChildren(r.par ? p(`Can be won with ${n(r.par, 'block')} in ${n(r.steps, 'tile')} of rolling.`) : p('This level wins itself without any blocks.', true),
      data.fair.every(Boolean) ? p('Still winnable after watching for the first 16 tiles.') : p('No win found if the player only watches for the first ' + (data.fair[0] ? 16 : 8) + ' tiles, so it may feel unfair.', true), row);
  };
  worker.postMessage({ id, level: level() });
}

function choice(items, get, set) {
  return Object.entries(items).map(([k, name]) => {
    const b = document.createElement('button'); b.textContent = name; b.setAttribute('aria-pressed', String(get()) === k);
    if (HUES[k]) b.style.boxShadow = `inset 0 -4px ${HUES[k]}`;
    b.onclick = () => { set(k); palette(); }; return b;
  });
}
function palette() {
  $('#tools').replaceChildren(...choice(TOOLS, () => tool, k => { tool = k; pending = null; }));
  const label = t => Object.assign(document.createElement('span'), { textContent: t }), row = [];
  if (['arrow', 'ball', 'goal'].includes(tool)) row.push(label(tool === 'goal' ? 'Open side' : 'Direction'), ...choice(DIR, () => opt.dir, k => { opt.dir = k; }));
  if (tool === 'dye' && !opt.color) opt.color = 'azure';
  if (['ball', 'goal', 'dye'].includes(tool)) { const c = { ...COLOR }; if (tool === 'dye') delete c['']; row.push(label('Colour'), ...choice(c, () => opt.color, k => { opt.color = k; })); }
  if (tool === 'goal') row.push(label('Turns every'), ...choice({ 0: 'Never', 3: '3', 4: '4', 5: '5', 6: '6' }, () => opt.turn, k => { opt.turn = +k; }), label('When full'), ...choice({ close: 'Closes', sink: 'Sinks' }, () => opt.sinks ? 'sink' : 'close', k => { opt.sinks = k === 'sink'; }));
  $('#options').replaceChildren(...row); tip();
}
function tip() { $('#tip').textContent = pending ? 'Now click the square for the other end of the well.' : TIPS[tool]; }

let stroke = null;
const paints = t => ['stone', 'water', 'erase'].includes(t);
function use(cell, t, more) {
  const [x, y] = cell;
  if (t === 'well') {
    if (!pending) pending = [x, y];
    else { const a = pending; pending = null; change(() => putWells(level(), a, [x, y])); }
    return tip();
  }
  change(() => put(level(), x, y, t, opt), more);
}
const canvas = $('#scene');
canvas.onpointerdown = e => {
  const c = view.pick(e.clientX, e.clientY); if (!c || e.button > 2) return;
  document.activeElement?.blur();
  const t = e.button === 2 ? 'erase' : tool;
  use(c, t);
  if (paints(t)) { stroke = { t, last: c.slice(0, 2) + '' }; canvas.setPointerCapture(e.pointerId); }
};
canvas.onpointermove = e => {
  const c = view.pick(e.clientX, e.clientY); view.setHover(c);
  if (stroke && c && c.slice(0, 2) + '' !== stroke.last) { stroke.last = c.slice(0, 2) + ''; use(c, stroke.t); }
};
canvas.onpointerup = canvas.onpointercancel = () => { stroke = null; };
canvas.onpointerleave = () => view.setHover(null);
canvas.oncontextmenu = e => e.preventDefault();

const field = (id, fn) => { $(id).onchange = e => change(() => fn(level(), e.target.value)); };
field('#name', (l, v) => { l.name = v.trim(); });
field('#hint', (l, v) => { // keep the hint next to the name in the file
  const { name, hint, ...rest } = l; levels[index] = { name, ...(v.trim() && { hint: v.trim() }), ...rest };
});
field('#w', (l, v) => resize(l, +v, l.map.length)); field('#h', (l, v) => resize(l, l.map[0].length, +v));
field('#time', (l, v) => { l.time = Math.max(10, Math.min(500, Math.round(+v) || 60)); });
const fresh = base => { let n = base, i = 2; while (levels.some(l => l.name === n)) n = `${base} ${i++}`; return n; };
$('#new').onclick = () => change(() => { levels.splice(++index, 0, blank(fresh('New level'))); });
$('#copy').onclick = () => change(() => { const c = structuredClone(level()); c.name = fresh(c.name + ' copy'); levels.splice(++index, 0, c); });
$('#delete').onclick = () => { const n = level().name; change(() => { levels.splice(index, 1); index = Math.min(index, levels.length - 1); }); say(`Deleted "${n}". Undo brings it back.`); };
const move = d => change(() => { const [l] = levels.splice(index, 1); index += d; levels.splice(index, 0, l); });
$('#up').onclick = () => move(-1); $('#down').onclick = () => move(1);
$('#undo').onclick = () => step(past, future); $('#redo').onclick = () => step(future, past);
$('#play').onclick = () => { localStorage.setItem('emberway.draft', JSON.stringify(level())); window.open('/?draft=1', 'emberway-draft'); };
$('#save').onclick = save;
async function save() {
  if (!dirty) return;
  const bad = problems(levels);
  if (bad.length) return say('Not saved. ' + bad.slice(0, 3).join('. '), true);
  try {
    const r = await fetch('/__levels', { method: 'POST', headers: { 'content-type': 'application/json', 'x-level-designer': '1' }, body: JSON.stringify({ version, levels }) }), j = await r.json();
    if (!r.ok) return say('Not saved. ' + j.error + (r.status === 409 ? ' Reload this page to choose which version to keep.' : ''), true);
    version = j.version; dirty = false; keep(); $('#save').disabled = true; say('Saved');
  } catch { say('Not saved. The dev server is not answering. Your changes are kept in this browser.', true); }
}
addEventListener('keydown', e => {
  const cmd = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (cmd && k === 's') { e.preventDefault(); document.activeElement?.blur(); return save(); }
  if (e.target.matches('input,textarea')) return;
  if (cmd && k === 'z') { e.preventDefault(); return e.shiftKey ? step(future, past) : step(past, future); }
  if (k === 'r' && !cmd) { opt.dir = turn(opt.dir, 1); palette(); }
  if (k === 'escape') { pending = null; tip(); }
});

async function start() {
  ({ version, levels } = await (await fetch('/__levels')).json());
  const work = JSON.parse(localStorage.getItem(WORK) || 'null');
  if (work && work.version === version) { levels = work.levels; dirty = true; }
  else if (work && confirm('The level file changed since your last unsaved edits here. OK keeps your edits and will replace the file when you save. Cancel drops them.')) { levels = work.levels; dirty = true; }
  keep(); palette(); open((parseInt(location.hash.slice(1)) || 1) - 1);
  let last = performance.now();
  view.r.setAnimationLoop(now => { view.frame(Math.min(.05, (now - last) / 1000), 0); last = now; });
}
start().catch(() => say('Could not load the levels. Open this page through npm run dev.', true));
if (import.meta.env.DEV) window.designer = { get level() { return level(); }, get dirty() { return dirty; }, view };
