// Counts visits, playing time and level results, so the makers can see where players get stuck.
// Off unless the build names a server (VITE_STATS_URL). It sends a random number, never a name, and players can turn it off in Settings.
// "emberway" was the working title. The stored names keep it, so nobody loses progress.
const ID = 'emberway.player', OFF = 'emberway.share';
const IDLE = 120, GAP = 30 * 60, EVERY = 15; // seconds: hands off counts as away, a long break starts a new visit, time between reports
const newId = () => { const a = crypto.getRandomValues(new Uint8Array(15)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_'); };
export class Track {
  constructor({ url, build = '', store = globalThis.localStorage, send, now = () => performance.now(), touch = false, refuse = false }) {
    this.url = url; this.build = build; this.store = store; this.now = now; this.touch = touch; this.refuse = refuse; this.send = send || ((body, last) => fetch(url, { method: 'POST', body, keepalive: last, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).then(r => r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429))); // a refused message is not worth repeating
    this.visit();
  }
  get able() { return !!this.url && !this.refuse; }
  get on() { if (!this.able) return false; try { return this.store.getItem(OFF) !== '0'; } catch { return false; } }
  get player() { try { let p = this.store.getItem(ID); if (!p) this.store.setItem(ID, p = newId()); return p; } catch { return this.once ||= newId(); } }
  visit() { this.id = newId(); this.t0 = this.last = this.touched = this.now(); this.active = 0; this.n = 0; this.tries = new Map(); this.cur = null; this.errors = []; this.sentAt = -Infinity; this.dirty = true; }
  // Called about once a second while the page is showing.
  tick() {
    const t = this.now(), gap = (t - this.last) / 1000; this.last = t;
    if (gap > GAP) { const c = this.cur; this.visit(); if (c) this.start(c.mode, c.level, c.num); }
    else if ((t - this.touched) / 1000 < IDLE) { this.active += Math.min(gap, 5); this.dirty = true; } // a sleeping page adds nothing
    if (this.dirty && (t - this.sentAt) / 1000 >= EVERY) this.flush();
  }
  input() { this.touched = this.now(); }
  start(mode, level, num = 0) {
    this.end('left'); this.cur = { n: ++this.n, mode, level, num, at: this.now(), from: this.active, blocks: 0, stars: 0, hints: 0, score: 0 };
    this.tries.set(this.cur.n, this.cur); this.dirty = true;
  }
  hint() { if (this.cur) { this.cur.hints++; this.mark(); } }
  end(result, more) { const c = this.cur; if (!c) return; Object.assign(c, more, { result }); c.secs = this.active - c.from; this.mark(); this.cur = null; }
  mark() { this.tries.set(this.cur.n, this.cur); this.dirty = true; }
  error(e) { const s = String(e?.message || e).slice(0, 200); if (this.errors.length < 5 && !this.errors.includes(s)) { this.errors.push(s); this.dirty = true; } }
  // Each report repeats the totals so far, so one that is lost or arrives twice does no harm.
  async flush(last = false) {
    if (!this.on) { this.tries.clear(); this.errors = []; return; }
    if ((!this.dirty && !this.tries.size) || (this.busy && !last)) return;
    const t = this.now(), age = x => Math.round(t - x), sent = [...this.tries.values()].slice(0, 100), errors = this.errors, was = JSON.stringify(sent), visit = this.id;
    this.dirty = false; this.sentAt = t; this.busy = true; this.errors = [];
    const body = JSON.stringify({ p: this.player, s: this.id, age: age(this.t0), active: Math.round(this.active), touch: this.touch, build: this.build, errors,
      tries: sent.map(({ at, from, ...c }) => ({ ...c, age: age(at), secs: Math.round(c.secs ?? this.active - from) })) });
    let ok = false; try { ok = await this.send(body, last); } catch { /* offline: the next report has it all */ }
    this.busy = false; if (visit !== this.id) return;
    if (ok) sent.forEach((c, i) => { if (this.tries.get(c.n) === c && c !== this.cur && JSON.stringify(c) === JSON.stringify(JSON.parse(was)[i])) this.tries.delete(c.n); });
    else { this.dirty = true; this.errors = [...errors, ...this.errors].slice(0, 5); }
  }
  // The switch in Settings. Turning it off also asks the server to erase what it has.
  async allow(yes) {
    try {
      if (yes) { this.store.removeItem(OFF); this.visit(); return; }
      const p = this.store.getItem(ID); this.store.setItem(OFF, '0'); this.store.removeItem(ID); this.visit();
      if (p) await this.send(JSON.stringify({ p, forget: true }), true);
    } catch { /* storage blocked or offline */ }
  }
  watch(doc = document, win = window) {
    if (!this.able) return;
    setInterval(() => { if (!doc.hidden) this.tick(); }, 1000); setTimeout(() => this.flush(), 3000);
    for (const e of ['pointerdown', 'keydown']) win.addEventListener(e, () => this.input(), { capture: true, passive: true });
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) this.flush(true); else this.tick(); });
    win.addEventListener('error', e => this.error(e.message || 'Error')); win.addEventListener('unhandledrejection', e => this.error(e.reason));
  }
}
