// Writes src/levels/extras.json: par, gem and one solution per level. The game works these out itself for a level that is missing here.
import { readFileSync, writeFileSync } from 'node:fs';
import { extras, hash } from '../src/extras.js';
const levels = JSON.parse(readFileSync(new URL('../src/levels/levels.json', import.meta.url)));
const out = Object.fromEntries(levels.map(l => [hash(l), extras(l)]));
writeFileSync(new URL('../src/levels/extras.json', import.meta.url), JSON.stringify(out).replace(/\},"/g, '},\n"') + '\n');
console.log(levels.map((l, i) => { const e = out[hash(l)]; return `${i + 1}:${e.par}${e.gem ? '' : ' no gem'}`; }).join(' '));
