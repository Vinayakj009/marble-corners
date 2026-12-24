// The page around the board: icons and the markup for each screen. No game state is changed here.
import { ITEMS, KINDS, WORLDS, find } from './items.js';
import { AWARDS } from './save.js';
import { paint } from './skins.js';
const svg = (d, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
export const icon = {
  grow: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), shrink: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
  home: svg('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'), again: svg('<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>'), fast: svg('<path d="M4 5l8 7-8 7zM12 5l8 7-8 7z"/>', 1),
  hint: svg('<path d="M9 18h6M10 21h4M8.5 15A6.5 6.5 0 1 1 15.5 15z"/>'), gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
  star: svg('<path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/>', 1), gem: svg('<path d="M12 2l7 9-7 11-7-11z"/>', 1), coin: '<i class="coin"></i>',
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), day: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  rush: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M10 2.5h4"/>'), grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  look: svg('<circle cx="12" cy="12" r="8.5"/><path d="M4.5 8.5c5 2 10 2 15 0M4.5 15.5c5-2 10-2 15 0"/>'), cup: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8"/>'), skip: svg('<path d="M6 5l9 7-9 7zM18 5v14"/>'), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), block: svg('<path d="M4 4h16v5h-7a4 4 0 0 0-4 4v7H4zM16 16h4v4h-4z"/>', 1),
};
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const stars3 = (mask, cls = '') => `<span class="stars ${cls}">${[1, 2, 4].map(b => `<i class="${mask & b ? 'on' : ''}">${icon.star}</i>`).join('')}</span>`;
const coins = n => `<span class="coins">${icon.coin}<b>${n}</b></span>`;

export const shell = `
  <div class="hud" id="hud" hidden>
    <div class="top"><div class="right"><button class="round" id="home" aria-label="Home">${icon.home}</button><button class="round fs" id="full" aria-label="Full screen">${icon.grow}</button></div>
      <div class="name"><b id="title"></b><span id="count"></span></div>
      <span class="coins" id="purse">${icon.coin}<b></b></span></div>
    <div class="clock" id="clock"><i></i></div>
    <div class="low-bar" id="deck">
      <div class="say" id="say" role="status"></div>
      <div class="aims" id="aims"></div>
      <div class="bottom">
        <button id="help">${icon.hint}<span></span></button>
        <button class="go" id="go" aria-label="Restart level">${icon.again}<span>Restart</span></button>
        <button id="fast" aria-pressed="false" aria-label="Fast forward">${icon.fast}<span>Fast</span></button>
      </div>
    </div>
  </div>
  <div class="front" id="front" hidden></div>
  <div class="pops" id="pops" aria-hidden="true"></div>
  <div class="modal" id="modal" hidden><div class="card" id="card" role="dialog" aria-modal="true"></div></div>
  <div class="toasts" id="toasts" role="status"></div>`;

// Why full screen is worth it, shown where coins are paid.
export const fullNote = (more, on) => on ? (more ? `<p class="fullnote">${icon.shrink}Full screen bonus <b>+${more}</b></p>` : '') : `<button class="fullask" data-do="full">${icon.grow}<span>Play full screen for <b>50% more coins</b></span></button>`;
export const install = () => `<h1>Play full screen</h1><p>This browser opens a page full screen only from the home screen.</p><ol class="steps"><li>Open the browser's Share or menu button.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open Marble Corners from its new icon.</li></ol><p>You get a bigger board and 50% more coins on every win.</p><div class="row"><button class="go" data-do="close">Got it</button></div>`;

export function front(save, levels, next, full) {
  const total = save.stars, up = save.next, goals = save.today(), left = goals.filter(g => !g.paid).length, streak = save.streak(), did = save.d.daily.last;
  return `<div class="front-top"><h1>Marble Corners</h1><div class="right"><span class="coins">${icon.coin}<b>${save.d.coins}</b></span><button class="round fs" data-do="full" aria-label="${full ? 'Leave full screen' : 'Full screen'}">${full ? icon.shrink : icon.grow}</button><button class="round" data-do="settings" aria-label="Settings">${icon.gear}</button></div></div>
  <div class="panel" id="panel">
    ${up ? `<button class="goalbar" data-do="looks" data-tab="${up.kind}"><span>${up.stars - total} more ${up.stars - total === 1 ? 'star' : 'stars'} for <b>${up.name}</b></span><i><u style="width:${Math.max(4, 100 * total / up.stars)}%"></u></i></button>` : ''}
    ${full ? '' : fullNote(0, false)}
    <button class="go play" data-do="play"><b>${total ? 'Continue' : 'Play'}</b><small>Level ${next + 1}, ${esc(levels[next].name)}</small></button>
    <div class="tiles">
      <button data-do="daily" class="${did === save.d.goals.day ? 'did' : 'fresh'}">${icon.day}<b>Daily</b><small>${did === save.d.goals.day ? 'Done today' : streak ? `Streak ${streak}` : 'New'}</small></button>
      <button data-do="rush">${icon.rush}<b>Rush</b><small>${save.d.stats.rush ? `Best ${save.d.stats.rush}` : '60 sec'}</small></button>
      <button data-do="levels">${icon.grid}<b>Levels</b><small>${total} of ${levels.length * 3}</small></button>
      <button data-do="looks">${icon.look}<b>Looks</b><small>${save.d.owned.length} owned</small></button>
      <button data-do="awards">${icon.cup}<b>Goals</b><small>${left ? `${left} to do` : 'All done'}</small></button>
    </div>
  </div>`;
}
export function levelList(save, levels, index, dev) {
  const parts = [];
  for (let w = 0; w * 10 < levels.length; w++) {
    const t = WORLDS[w % WORLDS.length], part = levels.slice(w * 10, w * 10 + 10), got = part.reduce((a, l) => a + (l && stars(save, l)), 0);
    parts.push(`<section style="--w:${t.bg};--t:${t.tiles[0]};--d:${t.ink}"><h2>${t.name}<small>${got} of ${part.length * 3}</small></h2><div class="grid">${part.map((l, k) => {
      const i = w * 10 + k, open = save.open(levels, i);
      return `<button data-level="${i}" ${open ? '' : 'disabled'} class="${i === index ? 'on' : ''}" aria-label="Level ${i + 1}, ${esc(l.name)}${open ? '' : ', locked'}"><b>${open ? i + 1 : icon.lock}</b>${stars3(save.d.stars[l.name] || 0)}</button>`;
    }).join('')}</div></section>`);
  }
  return `<h1>Levels</h1><p>Finish a level to open the next. You can always skip ahead by two.</p>${parts.join('')}<div class="row end"><button data-do="close">Back</button>${dev ? `<a href="/admin.html#${index + 1}">Level designer</a>` : ''}</div>`;
}
const stars = (save, l) => [1, 2, 4].filter(b => (save.d.stars[l.name] || 0) & b).length;
export function looks(save, tab) {
  return `<h1>Looks</h1><p>Win stars to unlock, or spend coins. ${coins(save.d.coins)}</p>
  <div class="tabs">${Object.entries(KINDS).map(([k, n]) => `<button data-do="looks" data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div>
  <div class="shop">${ITEMS[tab].map(i => { const own = save.owns(tab, i.id), on = save.d.equip[tab] === i.id, can = i.price && save.d.coins >= i.price;
    return `<button data-do="pick" data-kind="${tab}" data-id="${i.id}" class="${on ? 'on' : ''} ${own ? 'own' : ''}" ${own || can ? '' : 'aria-disabled="true"'}><span class="swatch" data-kind="${tab}" data-id="${i.id}"></span><b>${i.name}</b><small>${on ? 'Wearing' : own ? 'Wear' : i.stars ? `${icon.star}${i.stars} stars` : `${icon.coin}${i.price}`}</small></button>`; }).join('')}</div>
  <div class="row end"><button data-do="close">Back</button></div>`;
}
// Swatches are painted after the markup is in the page.
export function paintSwatches(root) {
  for (const s of root.querySelectorAll('.swatch')) {
    const { kind, id } = s.dataset;
    if (kind === 'block') { const [a, b] = find(kind, id).colors; s.innerHTML = `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="2" fill="${b}"/><path d="M2 2h20v5h-9a6 6 0 0 0-6 6v9H2z" fill="${a}"/><rect x="17" y="17" width="5" height="5" fill="${a}"/></svg>`; }
    else if (kind === 'ball') {
      const c = document.createElement('canvas'), p = paint(id, document.createElement('canvas')), n = 72; c.width = c.height = n; const g = c.getContext('2d'), src = p.getContext('2d').getImageData(0, 0, 512, 256).data, img = g.createImageData(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { // a small painted sphere
        const X = (x + .5) / n * 2 - 1, Y = (y + .5) / n * 2 - 1, r = X * X + Y * Y; if (r > 1) continue; const Z = Math.sqrt(1 - r), a = .5, y2 = Y * Math.cos(a) - Z * Math.sin(a), z2 = Y * Math.sin(a) + Z * Math.cos(a);
        const u = (Math.atan2(X, z2) / 6.2832 + .75) % 1, v = Math.acos(Math.max(-1, Math.min(1, -y2))) / 3.1416, o = (Math.floor(v * 255) * 512 + Math.floor(u * 511)) * 4, light = .62 + .45 * Math.max(0, -X * .45 - Y * .6 + Z * .6), k = (y * n + x) * 4;
        const t = id === 'plain' ? [255, 255, 255] : [src[o], src[o + 1], src[o + 2]]; [242, 160, 44].forEach((h, j) => { img.data[k + j] = Math.min(255, h * t[j] / 255 * light); }); img.data[k + 3] = r > .96 ? 255 * (1 - r) / .04 : 255;
      }
      g.putImageData(img, 0, 0); s.append(c);
    } else s.innerHTML = { none: '', dust: '<i style="--n:6px"></i><i style="--n:5px"></i><i style="--n:3px"></i>', ribbon: '<u></u>', bubbles: '<i class="o" style="--n:12px"></i><i class="o" style="--n:8px"></i><i class="o" style="--n:5px"></i>', confetti: '<i style="--n:7px;background:#e8694a"></i><i style="--n:7px;background:#2f8fe0"></i><i style="--n:7px;background:#e2447c"></i><i style="--n:7px;background:#8b4fe0"></i>', comet: '<u class="c"></u>' }[id];
  }
}
const bar = (got, n) => `<i class="bar"><u style="width:${100 * Math.min(1, got / n)}%"></u></i>`;
export function awards(save) {
  const row = (name, text, got, n, ok, pay) => `<li class="${ok ? 'ok' : ''}"><span class="tick">${ok ? icon.check : ''}</span><div><b>${name}</b>${text ? `<small>${text}</small>` : ''}${ok ? '' : bar(got, n)}</div><span class="coins">${ok ? 'Done' : `${icon.coin}<b>${pay}</b>`}</span></li>`;
  return `<h1>Today's goals</h1><p>Three new ones every day.</p><ul class="list">${save.today().map(g => row(g.text, '', g.got, g.n, g.paid, g.coins)).join('')}</ul>
  <h2>Awards<small>${save.d.awards.length} of ${AWARDS.length}</small></h2><ul class="list">${AWARDS.map(a => row(a.name, a.text, save.d.stats[a.stat], a.n, save.d.awards.includes(a.id), a.coins)).join('')}</ul><div class="row end"><button data-do="close">Back</button></div>`;
}
export function settings(save, dev, share = null) { // share: null when this copy sends nothing
  const s = save.d.set, range = (k, n) => `<label><span>${n}</span><input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"></label>`;
  return `<h1>Settings</h1><div class="form">${range('music', 'Music')}${range('sfx', 'Effects')}<label><span>Vibration</span><input type="checkbox" data-set="buzz" ${s.buzz ? 'checked' : ''}></label>${dev ? `<label><span>Open every level (testing)</span><input type="checkbox" data-set="all" ${save.d.all ? 'checked' : ''}></label>` : ''}${share === null ? '' : `<label><span>Share play statistics</span><input type="checkbox" data-set="share" ${share ? 'checked' : ''}></label>`}</div>${share === null ? '' : '<p>Playing time and level results help improve the game. They are sent under a random number, never your name. Turning this off also erases what was sent.</p>'}
  <p class="keys">Keyboard: arrows and Enter set a block, Space restarts, F is fast, H is a hint, G is full screen.</p>
  <div class="row end"><button class="go" data-do="close">Done</button><button data-do="wipe">Erase progress</button></div>`;
}
const upNext = (save, before) => { const n = save.next; return n ? `<div class="goalbar"><span>${n.stars - save.stars} more ${n.stars - save.stars === 1 ? 'star' : 'stars'} for <b>${n.name}</b></span><i><u data-to="${100 * save.stars / n.stars}" style="width:${100 * Math.min(before, n.stars) / n.stars}%"></u></i></div>` : ''; };
export function won(o) {
  const { save, r, sim, par, before, last, again, full, title = 'All home', extra = '' } = o;
  const goals = [['All balls home', 1], [par ? `${par} ${par === 1 ? 'block' : 'blocks'} or fewer` : 'Few blocks', 2], [sim.level.gem ? 'The gem' : 'Bonus star', 4]];
  return `<h1>${title}</h1><div class="big">${goals.map(([t, b], i) => `<div class="${r.now & b ? 'got' : r.mask & b ? 'had' : ''}" style="--i:${i}">${icon.star}<small>${t}</small></div>`).join('')}</div>
  <p class="sum"><span>${sim.used} ${sim.used === 1 ? 'block' : 'blocks'}</span><span>Chain ${o.chain}</span><span class="coins">${icon.coin}<b id="gain" data-n="${r.coins}">+0</b></span></p>${again ? '' : r.coins ? fullNote(r.more, full) : ''}${extra}
  ${(r.unlocked || []).map(i => `<div class="unlock"><span class="swatch" data-kind="${i.kind}" data-id="${i.id}"></span><div><small>Unlocked</small><b>${i.name}</b></div><button data-do="wear" data-kind="${i.kind}" data-id="${i.id}">Wear it</button></div>`).join('')}
  ${upNext(save, before)}
  <div class="row"><button class="go" data-do="${again ? 'restart' : last ? 'home' : 'next'}">${again ? 'Play again' : last ? 'Home' : 'Next level'}</button>${again ? '' : `<button data-do="restart">${r.mask === 7 ? 'Play again' : 'Go for 3 stars'}</button>`}</div>`;
}
export { stars3, coins };
