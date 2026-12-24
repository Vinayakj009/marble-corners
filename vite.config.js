import { defineConfig } from 'vite';
import levelsApi from './tools/levels-api.js';
export default defineConfig({
  base: './',
  plugins: [levelsApi()],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/level-backups/**'] } },
  build: { chunkSizeWarningLimit: 900 },
});
