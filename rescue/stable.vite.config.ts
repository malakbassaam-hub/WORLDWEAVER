import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { directorPlugin } from '../server/director/vite-plugin';
import {sceneDirectorPlugin} from './director-plugin';

const root = fileURLToPath(new URL('../', import.meta.url));
export default defineConfig(({command})=>({
  root,
  publicDir: command==='build'?false:'public',
  plugins: [directorPlugin(),sceneDirectorPlugin()],
  server: { host: '127.0.0.1', port: 6188, strictPort: true, watch: { ignored:['**/rescue/evidence/**','**/dist-rescue/**'] } },
  preview: { host: '127.0.0.1', port: 6189, strictPort: true },
  build: {
    outDir: 'dist-rescue',
    target: 'es2022',
    rollupOptions: { input: fileURLToPath(new URL('./studio.html', import.meta.url)) },
    chunkSizeWarningLimit: 1000,
  },
}));
