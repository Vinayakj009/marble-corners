// Builds the public copy into docs/, which GitHub Pages serves. Play statistics are only switched on here.
import { build } from 'vite';
import { writeFileSync } from 'node:fs';
process.env.VITE_STATS_URL = process.env.STATS_URL ?? 'https://mca.warool.com/play';
process.env.VITE_BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');
await build({ build: { outDir: 'docs', emptyOutDir: true } });
writeFileSync('docs/.nojekyll', '');
console.log(`docs/ is ready. Statistics go to ${process.env.VITE_STATS_URL || 'nowhere (off)'}`);
