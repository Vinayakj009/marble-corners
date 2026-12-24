// Ball patterns, drawn on a canvas in greys. The ball's own colour tints them, so a blue ball still reads as blue.
import * as THREE from 'three';
const W = 512, H = 256, made = new Map();
const DRAW = {
  stripe: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#4a4a4a'; c.fillRect(0, 104, W, 48); },
  dots: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#5c5c5c'; for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse((i + r % 2 / 2 + .25) * W / 6, 40 + r * 58, 21 / Math.sin((40 + r * 58) / H * Math.PI), 19, 0, 0, 7); c.fill(); } },
  beach: c => { for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : '#6a6a6a'; c.fillRect(i * W / 6, 0, W / 6 + 1, H); } c.fillStyle = '#fff'; c.fillRect(0, 0, W, 26); c.fillRect(0, H - 26, W, 26); },
  swirl: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.strokeStyle = '#5e5e5e'; c.lineWidth = 26; for (let k = -1; k < 5; k++) { c.beginPath(); for (let y = 0; y <= H; y += 4) c.lineTo(k * W / 4 + y * .75, y); c.stroke(); } },
  melon: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.strokeStyle = '#4f5a45'; c.lineWidth = 15; for (let k = 0; k < 8; k++) { c.beginPath(); for (let y = 0; y <= H; y += 8) c.lineTo((k + .5) * W / 8 + (y / 8 % 2 ? 9 : -9), y); c.stroke(); } },
  checker: c => { for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) { c.fillStyle = (x + y) % 2 ? '#fff' : '#484848'; c.fillRect(x * W / 10, y * H / 6, W / 10 + 1, H / 6 + 1); } },
  stars: c => { c.fillStyle = '#7d7d7d'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; for (let i = 0; i < 15; i++) { const x = (i * 139) % W, y = 34 + (i * 71) % (H - 68); c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 8 : 20, a = k * Math.PI / 5 - 1.57; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); } },
  planet: c => { const g = ['#fff', '#cfcfcf', '#8d8d8d', '#eee', '#b0b0b0', '#6f6f6f', '#ddd', '#fff']; g.forEach((f, i) => { c.fillStyle = f; c.fillRect(0, i * H / 8, W, H / 8 + 1); }); c.fillStyle = '#565656'; c.beginPath(); c.ellipse(170, 160, 46, 21, 0, 0, 7); c.fill(); },
  eye: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); for (const x of [128, 384]) { c.fillStyle = '#7a7a7a'; c.beginPath(); c.arc(x, 128, 54, 0, 7); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(x, 128, 27, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 14, 112, 9, 0, 7); c.fill(); } },
};
export function paint(id, canvas) { canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'); DRAW[id]?.(c); return canvas; }
export function skin(id) {
  if (!DRAW[id]) return null;
  if (!made.has(id)) { const t = new THREE.CanvasTexture(paint(id, document.createElement('canvas'))); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; made.set(id, t); }
  return made.get(id);
}
