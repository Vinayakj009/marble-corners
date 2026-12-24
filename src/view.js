import * as THREE from 'three';
import { DIRS, ORDER, halves, halfAt } from './sim.js';
import { WORLDS, find } from './items.js';
import { skin } from './skins.js';

export const HUES = { amber: '#f2a02c', azure: '#2f8fe0', rose: '#e2447c' };
const PLAIN = '#f1dfbd';
const YAW = { U: 0, R: -Math.PI / 2, D: Math.PI, L: Math.PI / 2 }; // turns a model that faces -z
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });
const UP = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Color();
const MAX = 500; // particles

export class View {
  // design: show start directions and highlight whole squares. pad: space kept clear above, below, left and right.
  constructor(canvas, { design = false, pad = [104, 128] } = {}) {
    this.canvas = canvas; this.design = design; this.pad = pad;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cfe3dc');
    this.camera = new THREE.PerspectiveCamera(32, 1, .1, 200);
    this.scene.add(new THREE.HemisphereLight('#d6e4dc', '#4a3020', 2.1));
    const moon = new THREE.DirectionalLight('#ffe9c9', 2.2);
    moon.position.set(-6, 14, -4); moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
    this.scene.add(moon);
    this.board = new THREE.Group(); this.scene.add(this.board);
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.theme = WORLDS[0]; this.wear = { ball: 'plain', block: 'coral', trail: 'none' };
    // All particles share one mesh. kind 0 tumbles and falls, kind 1 stays where it was dropped and shrinks.
    this.fx = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX);
    this.fx.frustumCulled = false; this.fx.count = 0; this.fx.setColorAt(0, C.set('#fff')); this.scene.add(this.fx); this.bits = [];
    this.zoom = 0; this.zoomTo = 0; this.jolt = 0; this.t = 0; this.rise = 1; this.eye = new THREE.Vector3();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
  pos(x, y, h = 0) { return new THREE.Vector3(x - (this.w - 1) / 2, h, y - (this.h - 1) / 2); }
  add(obj, x, y, h = 0, parent = this.board) {
    obj.position.copy(this.pos(x, y, h));
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    parent.add(obj); return obj;
  }

  // theme: one of WORLDS. intro: let the board swing up into place.
  load(sim, theme = this.theme, intro = false) {
    this.theme = theme; this.scene.background.set(theme.bg); this.rise = intro && !this.calm ? 0 : 1; this.zoom = this.zoomTo = this.jolt = 0;
    this.board.traverse(o => { o.geometry?.dispose(); [o.material].flat().forEach(m => m?.dispose()); });
    this.board.clear(); this.bits = [];
    this.sim = sim; this.w = sim.w; this.h = sim.h;
    this.blocks = new Map(); this.cocks = new Map();
    // The floor sits inside a tray: same outline as ever, with side walls the balls bounce off.
    const mid = [(this.w - 1) / 2, (this.h - 1) / 2], T = .25, TOP = .5, DEEP = .67;
    this.add(new THREE.Mesh(new THREE.BoxGeometry(this.w, .5, this.h), std(theme.base)), ...mid, -.42);
    const side = std(theme.wall), wall = (w, d, x, y) => this.add(new THREE.Mesh(new THREE.BoxGeometry(w, TOP + DEEP, d), side), mid[0] + x, mid[1] + y, (TOP - DEEP) / 2);
    for (const k of [-1, 1]) {
      wall(this.w + 2 * T, T, 0, k * (this.h + T) / 2);
      wall(T, this.h, k * (this.w + T) / 2, 0);
    }
    const slab = new THREE.BoxGeometry(.95, .2, .95), water = std(theme.water, { roughness: .15 });
    const half = new THREE.ExtrudeGeometry(this.triangle(.475, .03), { depth: .2, bevelEnabled: false });
    const tones = theme.tiles.map(c => std(c));
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = sim.tile(x, y);
      if (t === '~') this.add(new THREE.Mesh(slab, water), x, y, -.22);
      else halves(x, y).forEach((rot, n) => {
        const g = new THREE.Group(), m = new THREE.Mesh(half, tones[n]);
        m.rotation.x = Math.PI / 2; g.add(m); this.add(g, x, y).rotation.y = YAW[ORDER[rot]];
      });
      if (t === '#') this.stone(x, y);
      if ('0123'.includes(t)) this.add(this.blockModel(this.shade(x, y), '#c3c9c2'), x, y).rotation.y = YAW[ORDER[t]];
      if ('^>v<'.includes(t)) this.arrow(x, y, { '^': 'U', '>': 'R', v: 'D', '<': 'L' }[t]);
      if (t === '*') this.cocks.set(x + ',' + y, this.weathercock(x, y));
    }
    for (const [a, b] of sim.level.wells || []) { this.well(...a); this.well(...b); }
    for (const d of sim.level.dyes || []) this.dye(...d.at, d.color);
    this.goals = sim.goals.map(l => this.goal(l));
    this.balls = sim.balls.map(e => this.ball(e));
    this.gem = sim.gem ? this.gemModel(...sim.gem) : null; this.ghost = null;
    const mark = new THREE.Mesh(this.design ? new THREE.PlaneGeometry(.95, .95) : new THREE.ShapeGeometry(this.triangle(.475, .03)), new THREE.MeshBasicMaterial({ color: '#fffbe8', transparent: true, opacity: .6, depthWrite: false, side: THREE.DoubleSide }));
    mark.rotation.x = Math.PI / 2;
    this.hover = new THREE.Group(); this.hover.add(mark); this.hover.visible = false; this.board.add(this.hover);
    this.resize(); this.sync(true);
  }

  // The half of a square filled by a block with rotation 0: the lower left.
  triangle(e, gap) { return new THREE.Shape([[-e, -e + gap], [-e, e], [e - gap, e]].map(p => new THREE.Vector2(...p))); }
  shade(x, y) { return ['#8b9490', '#7f8985', '#969e99'][(x * 5 + y * 3) % 3]; }
  // A rough-cut stone cube with chamfered edges; the shade varies a little from tile to tile.
  stone(x, y) {
    const e = .41, shape = new THREE.Shape([[-e, -e], [e, -e], [e, e], [-e, e]].map(p => new THREE.Vector2(...p)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .72, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 });
    const m = new THREE.Mesh(geo, std(this.shade(x, y), { roughness: 1, flatShading: true }));
    m.rotation.x = -Math.PI / 2; m.position.y = .05;
    const g = new THREE.Group(); g.add(m); this.add(g, x, y);
  }
  // A cube with a corner path cut out, open to -z and +x. Orange ones are the player's, stone ones are fixed.
  blockModel(color = '#e8694a', path = '#ffd9b8') {
    const g = new THREE.Group(), E = .46, C = .29, H = .56;
    const solid = (pts, h, color) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: h, bevelEnabled: false }), std(color));
      m.rotation.x = Math.PI / 2; m.position.y = h; g.add(m);
    };
    solid([[-E, -E], [E, -E], [E, E], [-E, E]], .03, path); // path floor
    solid([[-E, -E], [-C, -E], [-C, .1], [-.1, C], [E, C], [E, E], [-E, E]], H, color);
    solid([[C, -E], [E, -E], [E, -C], [C, -C]], H, color);
    return g;
  }
  arrow(x, y, dir) {
    const s = new THREE.Shape([[0, .34], [.3, 0], [.12, 0], [.12, -.3], [-.12, -.3], [-.12, 0], [-.3, 0]].map(p => new THREE.Vector2(...p)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#fff6e0' }));
    m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group(); g.add(m); this.add(g, x, y, .012); g.rotation.y = YAW[dir];
  }
  weathercock(x, y) {
    const g = new THREE.Group(), m = std('#d8dfd2', { metalness: .5, roughness: .35 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .16, .5, 10), m); post.position.y = .25;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.8, .06, .08), m); arm.position.y = .54;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.13, .26, 4), std('#e2674a')); tip.rotation.z = -Math.PI / 2; tip.position.set(.42, .54, 0);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(.2, .26, .04), std('#e2674a')); tail.position.set(-.36, .6, 0);
    g.add(post, arm, tip, tail); this.add(g, x, y); g.userData.yaw = 0; return g;
  }
  well(x, y) {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.34, .09, 10, 28), std('#93a39c')); rim.rotation.x = -Math.PI / 2; rim.position.y = .05;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.3, 28), new THREE.MeshBasicMaterial({ color: '#030608' })); hole.rotation.x = -Math.PI / 2; hole.position.y = .015;
    g.add(rim, hole); this.add(g, x, y);
  }
  dye(x, y, color) {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.3, .06, 8, 4), std('#59483c')); rim.rotation.x = -Math.PI / 2; rim.position.y = .04;
    const ink = new THREE.Mesh(new THREE.CircleGeometry(.29, 4), std(HUES[color])); ink.rotation.x = -Math.PI / 2; ink.position.y = .03;
    g.add(rim, ink); this.add(g, x, y);
  }
  // Three walls round a hole. Turning goals stand on a turntable. Sinking goals have dark rims and stand in a dark slot.
  goal(l) {
    const g = new THREE.Group(), color = l.color ? HUES[l.color] : PLAIN;
    if (l.turn) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.49, .49, .05, 32), std('#a8623a')); t.position.y = .025; g.add(t); }
    const flat = (geo, c, y) => { const m = new THREE.Mesh(geo, c); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); };
    flat(new THREE.RingGeometry(.3, .36, 32), std(color), .06);
    flat(new THREE.CircleGeometry(.3, 32), new THREE.MeshBasicMaterial({ color: '#14211e' }), .058);
    const hood = new THREE.Group(); g.add(hood);
    const wall = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .62, d), std(color)); m.position.set(x, .31, z); hood.add(m); };
    wall(.08, .9, -.41, 0); wall(.08, .9, .41, 0); wall(.9, .08, 0, .41);
    if (l.sinks) {
      const dark = std('#2b3a36'), rim = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .1, d), dark); m.position.set(x, .6, z); hood.add(m); };
      rim(.1, .92, -.41, 0); rim(.1, .92, .41, 0); rim(.92, .1, 0, .41);
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(.95, .95), dark); slot.rotation.x = -Math.PI / 2; slot.position.y = .012; g.add(slot);
    }
    // Once a ball is in, a front wall and a lid close the goal into a full cube.
    const lid = new THREE.Group(), front = new THREE.Mesh(new THREE.BoxGeometry(.74, .62, .08), std(color));
    lid.add(new THREE.Mesh(new THREE.BoxGeometry(.9, l.sinks ? .04 : .08, .9), std(color)));
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .04, 32), std(PLAIN)); seal.position.y = l.sinks ? .02 : .05; lid.add(seal);
    front.position.z = -.41; lid.visible = front.visible = false; (l.sinks ? g : hood).add(lid); hood.add(front);
    hood.rotation.y = YAW[l.open];
    this.add(g, l.x, l.y); return { hood, yaw: hood.rotation.y, open: l.open, sinks: l.sinks, lid, front, seal, shut: 0 };
  }
  ball(e) {
    const g = new THREE.Group(), mat = std(HUES[e.color], { roughness: .35 });
    if (!this.design) mat.map = skin(this.wear.ball);
    const body = new THREE.Mesh(new THREE.SphereGeometry(.26, 28, 20), mat); body.rotation.set(.5, .4, .3); g.add(body);
    if (this.design) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.13, .24, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      tip.rotation.x = -Math.PI / 2; tip.position.z = -.38; g.add(tip); g.rotation.y = YAW[e.dir];
    }
    this.add(g, e.x, e.y, .28);
    return { g, mat, body, last: g.position.clone(), run: 0, color: e.color, drop: 0, slip: new THREE.Vector3() };
  }

  gemModel(x, y) {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.OctahedronGeometry(.2), std('#8b4fe0', { roughness: .15, metalness: .1, flatShading: true, emissive: '#4a1f9a', emissiveIntensity: .5 }));
    m.scale.y = 1.25; g.add(m); return this.add(g, x, y, .62);
  }
  // Shows where to tap: a see-through block over a beating triangle.
  setGhost(b) {
    if (this.ghost) { this.board.remove(this.ghost); this.ghost.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.ghost = null; }
    if (!b) return;
    const g = this.blockModel(...find('block', this.wear.block).colors);
    g.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = .6; o.material.depthWrite = false; } });
    const mark = new THREE.Mesh(new THREE.ShapeGeometry(this.triangle(.475, .03)), new THREE.MeshBasicMaterial({ color: '#ff4a1c', transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }));
    mark.rotation.x = Math.PI / 2; mark.position.y = .04; mark.renderOrder = 5; g.add(mark); g.userData = { mark };
    this.add(g, b.x, b.y); g.traverse(o => { o.castShadow = false; }); g.rotation.y = YAW[ORDER[b.rot]]; this.ghost = g;
  }
  // Where a tile is on the page, for labels that float over the board.
  screen(x, y, h = .6) { const p = this.pos(x, y, h).project(this.camera), b = this.canvas.getBoundingClientRect(); return [b.left + (p.x + 1) / 2 * b.width, b.top + (1 - p.y) / 2 * b.height]; }

  // Brings blocks, goal walls and weathercocks in line with the sim.
  sync(snap) {
    for (const [b, m] of this.blocks) if (!this.sim.blocks.includes(b)) { this.board.remove(m); this.blocks.delete(b); }
    for (const b of this.sim.blocks) if (!this.blocks.has(b)) {
      const m = this.add(this.blockModel(...find('block', this.wear.block).colors), b.x, b.y);
      m.rotation.y = YAW[ORDER[b.rot]]; m.userData.s = this.calm || snap ? 1 : .35; m.userData.v = 0; m.scale.setScalar(m.userData.s); this.blocks.set(b, m);
    }
    for (const [k, m] of this.cocks) m.userData.yaw = -(this.sim.cocks.get(k) || 0) % 2 * Math.PI / 2;
    this.sim.goals.forEach((l, i) => {
      const v = this.goals[i];
      if (l.open && l.open !== v.open) {
        const quarter = (ORDER.indexOf(l.open) - ORDER.indexOf(v.open) + 4) % 4;
        v.yaw -= quarter * Math.PI / 2; v.open = l.open;
      }
      if (snap) v.hood.rotation.y = v.yaw;
    });
  }
  bit(p, v, color, size, life, kind = 0) { if (this.bits.length < MAX) this.bits.push({ p, v, color, size, life, full: life, kind, spin: Math.random() * 6 }); }
  burst(x, y, color, n = 10, power = 1) {
    if (this.calm || !this.w) return;
    const colors = [color].flat();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = (.8 + Math.random() * 1.9) * power;
      this.bit(this.pos(x, y, .35), new THREE.Vector3(Math.cos(a) * s, (1.8 + Math.random() * 2.6) * power, Math.sin(a) * s), colors[i % colors.length], .035 + Math.random() * .055, .5 + Math.random() * .4);
    }
  }
  // Falls over the whole board after a win.
  confetti() {
    if (this.calm) return;
    const c = ['#e8694a', '#f2a02c', '#2f8fe0', '#e2447c', '#8b4fe0', '#ffffff'];
    for (let i = 0; i < 130; i++) this.bit(new THREE.Vector3((Math.random() - .5) * this.w, 2.5 + Math.random() * 4, (Math.random() - .5) * this.h), new THREE.Vector3((Math.random() - .5) * 2, -.5 - Math.random(), (Math.random() - .5) * 2), c[i % c.length], .05 + Math.random() * .05, 1.3 + Math.random() * .9, 2);
  }
  // Watches real frame times. If frames keep coming late, it draws fewer pixels: 2, then 1.5, then 1.
  pace(ms) {
    if (ms > 250) { this.slow = 0; return; } // was in the background
    this.slow = Math.max(0, (this.slow || 0) + (ms > 24 ? 1 : -.5));
    const now = Math.min(devicePixelRatio, this.sharp || 2);
    if (this.slow > 45 && now > 1) { this.sharp = now > 1.5 ? 1.5 : 1; this.slow = 0; this.resize(); }
  }
  shake(n) { if (!this.calm) this.jolt = Math.max(this.jolt, n); }
  // Turns the ball as far as it has travelled, and leaves its trail.
  roll(v, e, p) {
    const d = V.copy(p).sub(v.last); d.y = 0; const far = d.length(); v.last.copy(p);
    if (far < 1e-5 || far > .9) return; // still, or came out of a well
    v.body.quaternion.premultiply(Q.setFromAxisAngle(d.normalize().cross(UP).negate(), far / .26));
    if (this.calm || this.design || e.state !== 'run') return;
    v.run += far; const trail = this.wear.trail, gap = { ribbon: .07, bubbles: .3, confetti: .13, comet: .05, dust: .2 }[trail];
    if (!gap) return;
    while (v.run > gap) {
      v.run -= gap; const r = () => (Math.random() - .5), q = p.clone(), hue = HUES[e.color];
      if (trail === 'ribbon') { q.y = .16; this.bit(q, new THREE.Vector3(), hue, .13, .55, 1); }
      else if (trail === 'comet') { q.x += r() * .16; q.z += r() * .16; this.bit(q, new THREE.Vector3(r() * .3, .3, r() * .3), Math.random() < .35 ? '#ffffff' : hue, .06 + Math.random() * .1, .75, 1); }
      else if (trail === 'bubbles') { q.x += r() * .2; q.z += r() * .2; this.bit(q, new THREE.Vector3(r() * .2, .9, r() * .2), '#ffffff', .05 + Math.random() * .05, .9, 1); }
      else if (trail === 'confetti') this.bit(q, new THREE.Vector3(r() * 1.4, 1.3 + Math.random(), r() * 1.4), ['#e8694a', '#2f8fe0', '#e2447c', '#8b4fe0', '#ffffff'][Math.random() * 5 | 0], .045, .6);
      else { q.y = .06; q.x += r() * .2; q.z += r() * .2; this.bit(q, new THREE.Vector3(r() * .3, .25, r() * .3), this.theme.bg, .05 + Math.random() * .04, .5, 1); }
    }
  }
  frame(dt, phase) {
    if (!this.sim) return;
    const ease = this.calm ? 1 : 1 - Math.exp(-dt * 18);
    this.t += dt;
    for (const m of this.blocks.values()) { // springs up to size, a little past it and back
      const u = m.userData, h = Math.min(dt, .033); u.v += ((1 - u.s) * 520 - u.v * 24) * h; u.s += u.v * h; m.scale.set(1 + (u.s - 1) * .5, Math.max(.05, u.s), 1 + (u.s - 1) * .5);
    }
    if (this.gem) {
      if (this.sim.gem) { this.gem.rotation.y += dt * 1.8; this.gem.position.y = .62 + Math.sin(this.t * 2.6) * .06; } // taken gems leap up and shrink
      else { this.gem.rotation.y += dt * 16; this.gem.position.y += dt * 2.6; this.gem.scale.multiplyScalar(Math.exp(-dt * 6)); if (this.gem.scale.x < .05) this.gem.visible = false; }
    }
    if (this.ghost) { const b = .5 + .5 * Math.sin(this.t * 6); this.ghost.userData.mark.material.opacity = .3 + .65 * b; this.ghost.scale.setScalar(this.calm ? 1 : .97 + .05 * b); }
    for (const m of this.cocks.values()) m.rotation.y += (m.userData.yaw - m.rotation.y) * ease;
    for (const v of this.goals) v.hood.rotation.y += (v.yaw - v.hood.rotation.y) * ease;
    this.goals.forEach((v, i) => {
      const k = this.sim.balls.findIndex(e => e.state === 'home' && e.goal === i);
      if (k < 0) v.shut = 0;
      else if (v.sinks) v.shut = this.calm ? 1 : Math.min(1, v.shut + dt * 5); // clear of the floor before the next ball is over it
      else if (this.balls[k].drop >= 1) v.shut = this.calm ? 1 : Math.min(1, v.shut + dt * 4);
      v.lid.visible = v.shut > 0; v.front.visible = v.shut > 0 && !v.sinks;
      if (v.sinks) { v.hood.position.y = -.7 * v.shut; v.hood.visible = v.shut < 1; }
      if (!v.shut) return;
      v.seal.material.color.set(HUES[this.sim.balls[k].color]); // shows which ball is inside
      if (v.sinks) { v.lid.position.y = .07; v.lid.scale.set(v.shut, 1, v.shut); return; }
      v.lid.position.y = .66 + (1 - v.shut) ** 2 * .7; v.front.scale.y = v.shut; v.front.position.y = .31 * v.shut;
    });
    this.sim.balls.forEach((e, i) => {
      const v = this.balls[i];
      if (e.color !== v.color) { v.color = e.color; v.mat.color.set(HUES[e.color]); }
      const [dx, dy] = DIRS[e.dir];
      const travel = e.state !== 'run' ? 0 : e.bump ? Math.min(phase, 1 - phase) * .5 : (e.tx !== e.x || e.ty !== e.y) ? phase : 0;
      const p = this.pos(e.x + dx * travel, e.y + dy * travel, .28);
      if (this.catchUp) v.slip.copy(v.g.position).sub(p); // glide instead of jumping when a tap changes a ball's path
      p.add(v.slip.multiplyScalar(Math.exp(-dt * 16)));
      if (e.state === 'home') { v.drop = Math.min(1, v.drop + dt * 3); p.y -= v.drop * v.drop * (this.goals[e.goal].sinks ? .75 : .17); } // settles in the hole and stays, so a full goal looks full
      this.roll(v, e, p);
      v.g.position.copy(p); v.g.visible = e.state !== 'out' && !(v.drop === 1 && this.goals[e.goal]?.sinks);
    });
    this.catchUp = false;
    this.bits = this.bits.filter(b => (b.life -= dt) > 0);
    this.bits.forEach((b, i) => {
      if (b.kind === 0) b.v.y -= 9 * dt; else if (b.kind === 2) { b.v.y = Math.max(-2.6, b.v.y - 2 * dt); b.p.x += Math.sin(b.life * 7 + b.spin) * dt * .8; }
      b.p.addScaledVector(b.v, dt); if (b.kind !== 1 && b.p.y < .04 && b.v.y < 0) { b.p.y = .04; b.v.set(b.v.x * .5, -b.v.y * .35, b.v.z * .5); }
      const s = b.size * (b.kind === 1 ? b.life / b.full : Math.min(1, b.life * 3)); b.spin += dt * 9;
      M4.compose(b.p, Q.setFromAxisAngle(UP, b.spin), V.set(s, b.kind === 2 ? s * .3 : s, s)); this.fx.setMatrixAt(i, M4); this.fx.setColorAt(i, C.set(b.color));
    });
    this.fx.count = this.bits.length; this.fx.instanceMatrix.needsUpdate = true; this.fx.instanceColor.needsUpdate = true;
    // The camera leans in for the last roll, jolts on knocks, and the board swings up at the start.
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 3)); this.jolt *= Math.exp(-dt * 9);
    this.camera.position.copy(this.eye).multiplyScalar(1 - this.zoom * .09);
    if (this.jolt > .002) { this.camera.position.x += Math.sin(this.t * 71) * this.jolt; this.camera.position.z += Math.cos(this.t * 83) * this.jolt; }
    if (this.rise < 1) this.rise = Math.min(1, this.rise + dt * 2.2);
    const up = (1 - this.rise) ** 3; this.board.position.y = -2.2 * up; this.board.rotation.x = -.35 * up; this.board.scale.setScalar(1 - .12 * up);
    this.r.render(this.scene, this.camera);
  }

  // Finds the closest camera that keeps the whole board clear of the HUD.
  resize() {
    const W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1, pr = Math.min(devicePixelRatio, this.sharp || 2);
    this.r.setPixelRatio(pr); this.r.setSize(W, H, false);
    this.camera.aspect = W / H;
    if (!this.w) return;
    const [top, bottom, left = 0, right = 0] = this.pad, side = 12;
    const [up, back] = !this.design && W - left - right < (H - top - bottom) * 1.02 ? [.975, .22] : [.9, .436]; // look down more steeply where the screen is tall
    const corners = [];
    for (const x of [-.25 - .5, this.w - .25]) for (const y of [-.75, this.h - .25]) for (const h of [-.5, .8]) corners.push(this.pos(x, y, h));
    this.camera.clearViewOffset();
    const fits = d => {
      this.camera.position.set(0, d * up, d * back); this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld(); this.camera.updateProjectionMatrix();
      const q = corners.map(c => c.clone().project(this.camera));
      const ys = q.map(c => (1 - c.y) / 2 * H), lo = Math.min(...ys), hi = Math.max(...ys);
      this.shift = (lo + hi) / 2 - (top + H - bottom) / 2;
      return hi - lo <= H - top - bottom && Math.max(...q.map(c => Math.abs(c.x))) * W / 2 <= (W - left - right) / 2 - side;
    };
    let lo = 4, hi = 120;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    fits(hi); this.eye.copy(this.camera.position);
    this.camera.setViewOffset(W, H, (right - left) / 2, this.shift, W, H);
  }
  pick(cx, cy) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2), this.camera);
    const p = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!p) return null;
    const x = Math.round(p.x + (this.w - 1) / 2), y = Math.round(p.z + (this.h - 1) / 2);
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? [x, y, halfAt(x, y, p.x + (this.w - 1) / 2 - x, p.z + (this.h - 1) / 2 - y)] : null;
  }
  setHover(cell) {
    this.hover.visible = !!cell;
    if (!cell) return;
    const [x, y, rot = halves(x, y)[0]] = cell;
    this.hover.position.copy(this.pos(x, y, .015)); this.hover.rotation.y = YAW[ORDER[rot]];
  }
}
