// Music and effects are synthesised as they play, so there are no audio files to load.
let ctx, out, musicBus, sfxBus, echo, vol = { music: .5, sfx: .8 };
const hz = n => 440 * 2 ** ((n - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];
// One song per world, then home and Rush. chords are semitones above root; each lasts a bar.
const SONGS = [
  { bpm: 92, root: 57, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'marimba' },
  { bpm: 84, root: 55, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [5, 9, 12]], lead: 'bell' },
  { bpm: 100, root: 52, chords: [[0, 3, 7], [-2, 2, 5], [3, 7, 10], [-4, 0, 3]], lead: 'pluck', minor: true },
  { bpm: 88, root: 53, chords: [[0, 4, 7], [4, 7, 11], [-3, 0, 4], [5, 9, 12]], lead: 'bell' },
  { bpm: 96, root: 50, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'marimba', minor: true },
];
const RUSH = { bpm: 126, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'pluck', minor: true };
let song = SONGS[0], level = 0, step = 0, nextAt = 0, timer, chord = song.chords[0], motif = [];

export function setVolume(v) {
  vol = { ...vol, ...v }; if (!ctx) return;
  musicBus.gain.setTargetAtTime(vol.music * 1.15, ctx.currentTime, .05); sfxBus.gain.setTargetAtTime(vol.sfx, ctx.currentTime, .02);
}
function start() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return true; }
  if (navigator.userActivation?.hasBeenActive === false) return false; // browsers block sound before the first tap
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
  ctx = new A();
  out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.connect(ctx.destination);
  musicBus = ctx.createGain(); sfxBus = ctx.createGain(); musicBus.connect(out); sfxBus.connect(out);
  // a short made-up room
  const n = ctx.sampleRate * 1.6, buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  echo = ctx.createConvolver(); echo.buffer = buf; const wet = ctx.createGain(); wet.gain.value = .22; echo.connect(wet).connect(out);
  musicBus.gain.value = 0; setVolume({}); nextAt = ctx.currentTime + .1; timer = setInterval(schedule, 60);
  document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume());
  return true;
}
export const wake = start;
// note: midi number. o: type, len, vol, at, bus, slide, attack, cut (low-pass)
function note(n, { type = 'sine', len = .3, vol: v = .1, at = 0, bus = sfxBus, slide = 1, attack = .004, cut, wet = true } = {}) {
  const t = at || ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = hz(n);
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  let end = o; if (cut) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); end = q; }
  end.connect(g); g.connect(bus); if (wet && (bus === musicBus ? vol.music : vol.sfx) > 0) { const s = ctx.createGain(); s.gain.value = bus === musicBus ? vol.music * .5 : vol.sfx * .7; g.connect(s).connect(echo); }
  o.start(t); o.stop(t + len + .02);
}
let hiss;
function noise({ len = .08, vol: v = .1, at = 0, bus = sfxBus, freq = 3000, type = 'bandpass', q = .8, slide = 1 } = {}) {
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = at || ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * .5); s.stop(t + len + .02);
}
const LEADS = {
  marimba: (n, at, v) => { note(n, { len: .5, vol: v, at, bus: musicBus }); note(n + 24, { len: .09, vol: v * .35, at, bus: musicBus }); },
  bell: (n, at, v) => { note(n + 12, { len: 1.1, vol: v * .7, at, bus: musicBus }); note(n + 31, { len: .5, vol: v * .16, at, bus: musicBus }); },
  pluck: (n, at, v) => note(n, { type: 'triangle', len: .35, vol: v * 1.2, at, bus: musicBus, cut: 1800 }),
};
// Music choice: a world number, or 'rush'. Strength 0 is calm, 1 is playing, 2 is hurried.
export function music(which, strength = 1) { const s = which === 'rush' ? RUSH : SONGS[which % SONGS.length]; if (s !== song) { song = s; step = 0; motif = []; } level = strength; }
function schedule() {
  if (ctx.state !== 'running') return;
  if (nextAt < ctx.currentTime - .3) nextAt = ctx.currentTime + .05; // after a pause, carry on rather than catch up
  const len = 60 / (song.bpm * (level === 2 && song !== RUSH ? 1.12 : 1)) / 4;
  while (nextAt < ctx.currentTime + .22) { if (vol.music > 0) beat(step, nextAt + (step % 2 ? len * .14 : 0), len); step++; nextAt += len; }
}
function beat(i, at, len) {
  const s = i % 16, bar = Math.floor(i / 16); chord = song.chords[bar % song.chords.length];
  const r = song.root, B = musicBus;
  if (s === 0) {
    for (const c of chord) note(r + c, { type: 'triangle', len: len * 17, vol: .035, at, bus: B, attack: len * 5, cut: 900 });
    if (bar % 4 === 0 || !motif.length) motif = Array.from({ length: 16 }, (_, k) => Math.random() < (k % 4 === 0 ? .8 : k % 2 ? .22 : .5) ? Math.floor(Math.random() * 5) : -1);
  }
  if ([0, 6, 10].includes(s)) note(r + chord[0] - 24 + (r + chord[0] < 52 ? 12 : 0), { len: len * 4, vol: s ? .12 : .17, at, bus: B, wet: false });
  const m = motif[s]; // the tune: chord tones on the beat, passing notes between
  if (m >= 0 && (level || s % 4 === 0)) LEADS[song.lead](r + 12 + (m < 3 ? chord[m] : chord[m - 3] + 12), at, s % 4 ? .045 : .065);
  if (!level) return;
  if (s % 4 === 2) noise({ len: .04, vol: .022, at, bus: B, freq: 7500, type: 'highpass' });
  if (s === 0 || s === 8) note(38, { len: .16, vol: .2, at, bus: B, slide: .45, wet: false });
  if (level === 2) { if (s % 2) noise({ len: .025, vol: .016, at, bus: B, freq: 9000, type: 'highpass' }); if (s === 4 || s === 12) noise({ len: .12, vol: .05, at, bus: B, freq: 1900 }); if (s % 8 === 4) note(38, { len: .12, vol: .13, at, bus: B, slide: .5, wet: false }); }
}
// The chain climbs a scale that fits whatever the music is doing.
const climb = n => { const minor = song.minor ? [0, 3, 5, 7, 10] : PENTA; return song.root + 12 + minor[n % 5] + 12 * Math.min(2, Math.floor(n / 5)); };
const chime = (n, v = .1) => { note(climb(n), { type: 'triangle', len: .35, vol: v }); note(climb(n) + 12, { len: .2, vol: v * .4 }); };
const now = d => ctx.currentTime + d;
const FX = {
  placed: () => { noise({ len: .03, vol: .22, freq: 1500 }); note(52, { len: .09, vol: .26, slide: .7, wet: false }); },
  removed: () => { note(60, { len: .1, vol: .12, slide: 1.5 }); noise({ len: .03, vol: .1, freq: 2600 }); },
  caught: n => { chime(n, .13); noise({ len: .12, vol: .12, freq: 900, slide: 4 }); note(84, { len: .4, vol: .05, at: now(.06) }); },
  turn: n => { chime(n, .13); noise({ len: .05, vol: .1, freq: 1200 }); }, corner: n => { chime(n, .09); noise({ len: .04, vol: .09, freq: 700 }); },
  bump: () => { note(43, { len: .1, vol: .26, slide: .6, wet: false }); noise({ len: .03, vol: .09, freq: 600 }); },
  crack: () => { noise({ len: .16, vol: .24, freq: 2200, slide: .3 }); note(48, { type: 'square', len: .1, vol: .05, slide: .5, cut: 900 }); },
  arrow: n => { chime(n, .07); noise({ len: .18, vol: .09, freq: 700, slide: 4 }); }, cock: n => { chime(n, .08); note(91, { type: 'square', len: .04, vol: .02 }); note(88, { type: 'square', len: .04, vol: .02, at: now(.07) }); },
  well: n => { note(72, { len: .28, vol: .12, slide: .3 }); note(48, { len: .28, vol: .12, slide: 3, at: now(.16) }); chime(n, .05); },
  dye: n => { for (let i = 0; i < 3; i++) note(64 + i * 5, { len: .09, vol: .09, slide: 1.6, at: now(i * .05) }); chime(n, .05); },
  gem: () => [76, 83, 88, 95].forEach((n, i) => note(n + (song.root - 57), { len: .5, vol: .08, at: now(i * .055) })),
  home: n => { note(45, { len: .25, vol: .3, slide: .5, wet: false }); [0, 4, 7].forEach((k, i) => note(song.root + 12 + (song.minor && k === 4 ? 3 : k), { type: 'triangle', len: .6, vol: .09, at: now(.03 + i * .05) })); chime(n, .06); },
  sunk: () => { noise({ len: .5, vol: .3, freq: 1400, slide: .2, q: .5 }); note(55, { len: .5, vol: .12, slide: .3 }); },
  late: () => [7, 3, 0].forEach((n, i) => note(song.root + n, { type: 'triangle', len: .5, vol: .1, at: now(i * .17) })),
  won: () => [0, 4, 7, 12, 16, 19, 24].forEach((k, i) => note(song.root + 12 + (song.minor && k % 12 === 4 ? k - 1 : k), { type: 'triangle', len: .9, vol: .075, at: now(.12 + i * .07) })),
  star: n => { note(song.root + 24 + [0, 4, 7][n % 3], { len: .8, vol: .13 }); note(song.root + 36 + [0, 4, 7][n % 3], { len: .5, vol: .05 }); noise({ len: .2, vol: .05, freq: 6000, type: 'highpass' }); },
  coin: n => { note(88 + n % 3, { type: 'square', len: .05, vol: .018 }); note(95, { type: 'square', len: .09, vol: .018, at: now(.04) }); },
  unlock: () => [60, 67, 72, 76, 79, 84].forEach((n, i) => { note(n, { type: 'triangle', len: 1, vol: .08, at: now(i * .09) }); note(n + 12, { len: .6, vol: .04, at: now(i * .09) }); }),
  press: () => note(69, { type: 'triangle', len: .06, vol: .09, slide: 1.2, wet: false }), no: () => note(50, { type: 'square', len: .12, vol: .04, cut: 700 }),
  tick: () => note(86, { len: .05, vol: .09, wet: false }), hint: () => [72, 79].forEach((n, i) => note(n, { len: .4, vol: .08, at: now(i * .09) })),
};
export function play(name, n = 0) { if (vol.sfx > 0 && FX[name] && start() && ctx.state !== 'closed') FX[name](n); }
// For tests: is sound running, and how loud has it been over the last moment?
let meter;
export function probe() {
  if (!ctx) return null; if (!meter) { meter = ctx.createAnalyser(); meter.fftSize = 8192; out.connect(meter); }
  const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d); return { state: ctx.state, peak: Math.max(...d.map(Math.abs)), rms: Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length) };
}
