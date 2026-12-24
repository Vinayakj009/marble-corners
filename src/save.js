// Progress: stars, coins, unlocks, awards, streaks. No page attached, so Node can test it.
import { ITEMS, starItems, find } from './items.js';
const KEY = 'emberway.save';
export const STAR = { win: 1, par: 2, gem: 4 };
export const day = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const dayNumber = s => Math.round(Date.UTC(...s.split('-').map((n, i) => n - (i === 1))) / 864e5);
const fresh = () => ({
  coins: 0, stars: {}, owned: ['ball.plain', 'block.coral', 'trail.none'], equip: { ball: 'plain', block: 'coral', trail: 'none' },
  stats: { wins: 0, gems: 0, turns: 0, chain: 0, rush: 0, rushRuns: 0, daily: 0, streak: 0, perfect: 0, caught: 0, unlocks: 0 },
  awards: [], daily: { last: '', streak: 0 }, goals: { day: '', got: {}, paid: [] }, set: { music: .5, sfx: .8, buzz: true }, fails: {}, seen: {}, all: false,
});
export const AWARDS = [
  ['wins', 1, 'First roll', 'Win a level'], ['wins', 10, 'Getting the angle', 'Win 10 times'], ['wins', 50, 'Steady hand', 'Win 50 times'],
  ['gems', 5, 'Magpie', 'Collect 5 gems'], ['gems', 30, 'Dragon', 'Collect 30 gems'],
  ['perfect', 1, 'Spotless', 'Get all 3 stars on a level'], ['perfect', 10, 'Perfectionist', '3 stars on 10 levels'], ['perfect', 50, 'Nothing left', '3 stars on 50 levels'],
  ['chain', 6, 'Smooth', 'Make a chain of 6'], ['chain', 12, 'Clockwork', 'Make a chain of 12'],
  ['caught', 5, 'Quick fingers', 'Set a block under a ball 5 times'], ['turns', 200, 'Corner shop', 'Turn balls 200 times'],
  ['rush', 5, 'In a hurry', 'Clear 5 boards in one Rush'], ['rush', 12, 'Unstoppable', 'Clear 12 boards in one Rush'],
  ['streak', 3, 'Regular', 'A 3 day streak'], ['streak', 7, 'Whole week', 'A 7 day streak'],
].map(([stat, n, name, text]) => ({ id: stat + n, stat, n, name, text, coins: n >= 30 || stat === 'streak' ? 60 : 30 }));
// Three of these each day.
const GOALS = [
  ['wins', 5, 'Win 5 levels'], ['gems', 3, 'Collect 3 gems'], ['turns', 25, 'Turn balls 25 times'], ['newStars', 4, 'Earn 4 new stars'],
  ['rushClears', 6, 'Clear 6 boards in Rush'], ['daily', 1, 'Finish the daily puzzle'], ['caught', 2, 'Set 2 blocks under a ball'], ['parWins', 3, 'Win 3 times at par'],
].map(([id, n, text]) => ({ id, n, text, coins: 25 }));
export const popcount = n => (n & 1) + (n >> 1 & 1) + (n >> 2 & 1);

export class Save {
  constructor(store = globalThis.localStorage) {
    this.store = store; const f = fresh();
    let d = {}; try { d = JSON.parse(store.getItem(KEY)) || {}; } catch { /* unreadable: start again */ }
    this.d = { ...f, ...d }; for (const k of ['equip', 'stats', 'daily', 'goals', 'set']) this.d[k] = { ...f[k], ...d[k] };
    if (!d.stars) { // carry over levels finished before stars existed
      try { for (const n of JSON.parse(store.getItem('emberway.done') || '[]')) this.d.stars[n] = STAR.win; } catch { /* nothing to carry */ }
      if (store.getItem('emberway.muted') === '1') this.d.set.music = this.d.set.sfx = 0;
    }
  }
  write() { try { this.store.setItem(KEY, JSON.stringify(this.d)); } catch { /* storage is full or blocked: keep playing */ } }
  // names: the levels that exist now, so stars from a deleted level are kept but not counted.
  get stars() { return Object.entries(this.d.stars).reduce((a, [k, n]) => a + (!this.names || this.names.has(k) ? popcount(n) : 0), 0); }
  pay(n) { this.d.coins += n; }
  spend(n) { if (this.d.coins < n) return false; this.d.coins -= n; this.write(); return true; }
  // Adds to a statistic and today's goals. Returns what was completed, as [{ kind, name, coins }].
  count(stat, n = 1, best = false) {
    const out = [], s = this.d.stats;
    if (stat in s) s[stat] = best ? Math.max(s[stat], n) : s[stat] + n;
    for (const a of AWARDS) if (a.stat === stat && s[stat] >= a.n && !this.d.awards.includes(a.id)) { this.d.awards.push(a.id); this.pay(a.coins); out.push({ kind: 'Award', name: a.name, coins: a.coins }); }
    if (!best) for (const g of this.today()) if (g.id === stat && !g.paid) {
      const got = this.d.goals.got[stat] = Math.min(g.n, (this.d.goals.got[stat] || 0) + n);
      if (got >= g.n) { this.d.goals.paid.push(stat); this.pay(g.coins); out.push({ kind: 'Daily goal', name: g.text, coins: g.coins }); }
    }
    this.write(); return out;
  }
  today(now = day()) {
    const g = this.d.goals; if (g.day !== now) { g.day = now; g.got = {}; g.paid = []; }
    const d = dayNumber(now), n = GOALS.length, i = d % n;
    return [i, (i + 3) % n, (i + 5) % n].map(k => ({ ...GOALS[k], got: g.got[GOALS[k].id] || 0, paid: g.paid.includes(GOALS[k].id) }));
  }
  // Records a campaign win. Stars add up over several tries.
  win(name, mask) {
    const old = this.d.stars[name] || 0, now = old | mask, fresh = popcount(now) - popcount(old), before = this.stars;
    this.d.stars[name] = now; delete this.d.fails[name];
    const coins = (old ? 3 : 10) + fresh * 10; this.pay(coins);
    const unlocked = starItems.filter(i => i.stars > before && i.stars <= this.stars); // looks earned by this win
    for (const i of unlocked) this.own(i.kind, i.id);
    this.write(); return { coins, fresh: now & ~old, mask: now, unlocked, perfect: now === 7 && old !== 7, first: !old };
  }
  own(kind, id) { const k = kind + '.' + id; if (!this.d.owned.includes(k)) this.d.owned.push(k); }
  owns(kind, id) { const i = find(kind, id); return this.d.owned.includes(kind + '.' + id) || (i.stars && this.stars >= i.stars); }
  buy(kind, id) { const i = find(kind, id); if (!i?.price || this.owns(kind, id) || !this.spend(i.price)) return false; this.own(kind, id); this.write(); return true; }
  wear(kind, id) { if (!this.owns(kind, id)) return false; this.d.equip[kind] = id; this.write(); return true; }
  get next() { return starItems.find(i => i.stars > this.stars) || null; }
  // One missed day is forgiven, so a streak survives a busy evening.
  daily(now = day()) {
    const d = this.d.daily; if (d.last === now) return null;
    const gap = d.last ? dayNumber(now) - dayNumber(d.last) : 99;
    d.streak = gap > 0 && gap <= 2 ? d.streak + 1 : 1; d.last = now;
    const coins = 30 + Math.min(10, d.streak) * 5; this.pay(coins); this.write(); return { coins, streak: d.streak };
  }
  streak(now = day()) { const d = this.d.daily; return d.last && dayNumber(now) - dayNumber(d.last) <= 2 ? d.streak : 0; }
  // Levels open in order, with room to skip two that are too hard.
  open(levels, i) { let done = 0; while (done < levels.length && this.d.stars[levels[done].name]) done++; let far = done; for (let k = done; k < levels.length; k++) if (this.d.stars[levels[k].name]) far = k + 1; return this.d.all || i <= Math.max(done, far) + 2; }
}
