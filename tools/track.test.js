import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../src/track.js';
function rig(more = {}) {
  const m = {}, out = [], r = { t: 0, ok: true, m, out };
  r.k = new Track({ url: 'x', now: () => r.t, store: { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }, send: async b => { out.push(JSON.parse(b)); return r.ok; }, ...more });
  r.run = async s => { for (let i = 0; i < s; i++) { r.t += 1000; r.k.tick(); await 0; await 0; await 0; } }; return r;
}
test('a win is reported once, with its time, and a restart is a separate try', async () => {
  const r = rig(); r.k.start('level', 'A', 1); await r.run(5); r.k.end('restart'); r.k.start('level', 'A', 1); r.k.hint(); await r.run(12); r.k.end('won', { blocks: 2, stars: 3 }); await r.k.flush(); await r.k.flush();
  const all = r.out.flatMap(m => m.tries), last = n => all.filter(t => t.n === n).at(-1);
  assert.equal(last(1).result, 'restart'); assert.equal(last(1).secs, 5); assert.equal(last(2).result, 'won'); assert.equal(last(2).secs, 12); assert.equal(last(2).hints, 1); assert.equal(last(2).stars, 3);
  assert.equal(r.k.tries.size, 0); assert.equal(new Set(r.out.map(m => m.p)).size, 1);
});
test('nothing is lost while offline', async () => {
  const r = rig(); r.ok = false; r.k.start('level', 'A', 1); r.k.end('late'); await r.k.flush(); r.ok = true; await r.run(40); assert.equal(r.out.at(-1).tries.length || r.out.some(m => m.tries[0]?.result === 'late'), true); assert.equal(r.k.tries.size, 0);
});
test('a result that lands while a report is on its way is still sent', async () => {
  let go; const seen = [], r = rig({ send: b => { seen.push(JSON.parse(b)); return new Promise(ok => { go = ok; }); } });
  r.k.start('level', 'A', 1); const p = r.k.flush(); r.k.end('won'); go(true); await p; const q = r.k.flush(); go(true); await q; assert.equal(seen.at(-1).tries[0].result, 'won');
});
test('time stops when nobody touches the game, and a long break is a new visit', async () => {
  const r = rig(); r.k.input(); await r.run(300); assert.ok(r.k.active <= 121, String(r.k.active)); const id = r.k.id; r.k.start('level', 'A', 1); r.t += 3600e3; r.k.tick(); assert.notEqual(r.k.id, id); assert.equal(r.k.cur.level, 'A'); assert.equal(r.k.active, 0);
});
test('off means off: no server, a browser that refuses tracking, or the switch in Settings', async () => {
  for (const more of [{ url: '' }, { refuse: true }]) { const r = rig(more); r.k.start('level', 'A', 1); await r.run(60); await r.k.flush(true); assert.equal(r.out.length, 0); assert.deepEqual(r.m, {}); }
  const r = rig(); r.k.start('level', 'A', 1); await r.run(20); const p = r.m['emberway.player']; await r.k.allow(false); assert.deepEqual(r.out.at(-1), { p, forget: true }); const n = r.out.length;
  r.k.start('level', 'A', 1); await r.run(60); assert.equal(r.out.length, n); assert.equal(r.m['emberway.player'], undefined); await r.k.allow(true); await r.run(20); assert.ok(r.out.length > n); assert.notEqual(r.out.at(-1).p, p);
});
