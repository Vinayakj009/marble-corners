// Lets the level designer read and save src/levels/levels.json. Runs only inside
// `npm run dev`; the built game has neither this nor the designer page.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format } from '../src/levels/format.js';
import { problems } from '../src/edit.js';
const KEEP = 30;
export const versionOf = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

export function save(root, { version, levels }) {
  const file = join(root, 'src/levels/levels.json'), backups = join(root, 'level-backups');
  const old = readFileSync(file, 'utf8');
  if (version !== versionOf(old)) return [409, { error: 'The level file changed outside this page since you opened it.' }];
  const bad = problems(levels);
  if (bad.length) return [422, { error: bad.join('. ') }];
  const text = format(levels);
  if (text !== old) {
    mkdirSync(backups, { recursive: true });
    writeFileSync(join(backups, `levels-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), old);
    for (const f of readdirSync(backups).filter(f => /^levels-.*\.json$/.test(f)).sort().slice(0, -KEEP)) rmSync(join(backups, f));
    writeFileSync(file + '.tmp', text); renameSync(file + '.tmp', file);
  }
  return [200, { version: versionOf(text) }];
}
export default function levelsApi() {
  return {
    name: 'levels-api', apply: 'serve',
    // A save refreshes open game tabs but leaves the designer, and its undo history, alone.
    handleHotUpdate({ file, server }) {
      if (!file.endsWith('/src/levels/levels.json')) return;
      server.ws.send({ type: 'custom', event: 'levels-changed' });
      return [];
    },
    configureServer(server) {
      const root = server.config.root;
      server.middlewares.use('/__levels', (req, res) => {
        const send = (code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method === 'GET') { const text = readFileSync(join(root, 'src/levels/levels.json'), 'utf8'); return send(200, { version: versionOf(text), levels: JSON.parse(text) }); }
        // Another website cannot set this header, so it cannot overwrite the levels.
        if (req.method !== 'POST' || req.headers['x-level-designer'] !== '1') return send(403, { error: 'Not allowed' });
        let body = '';
        req.setEncoding('utf8');
        req.on('data', d => { body += d; if (body.length > 5e6) req.destroy(); });
        req.on('end', () => { try { send(...save(root, JSON.parse(body))); } catch (e) { send(500, { error: String(e.message) }); } });
      });
    },
  };
}
