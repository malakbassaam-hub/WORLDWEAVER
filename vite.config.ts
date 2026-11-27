import { defineConfig } from 'vitest/config';
import { directorPlugin } from './server/director/vite-plugin';

// No `define` or env injection: secrets must never reach the client bundle.
// Gemini calls go through the Director proxy (server/director), mounted by
// directorPlugin() in the Node.js dev and preview servers at /api/director.
export default defineConfig({
  plugins: [directorPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false,
  },
  build: {
    // Two pages: the studio, and the Alpine Village viewer the studio's gallery opens inside itself.
    rollupOptions: { input: { main: 'index.html', photoreal: 'photoreal.html' } },
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    // Bounded worker concurrency: the default pool spawns one worker per test
    // file (81 files here), which oversubscribes a 12-logical-core machine and
    // was the root cause of intermittent cross-run test timeouts under full-suite
    // load (different heavy test each time, always passing in isolation — see
    // docs/submission/KIRO_EVIDENCE_PACK.md and src/engine/acceptance.test.ts).
    // Capping workers at the logical core count removes the oversubscription
    // without touching any test's assertions or raising more timeouts.
    pool: 'threads',
    // Capped below the logical core count (12) rather than at it: this host runs other
    // processes (the editor, this agent session) competing for the same cores, so pinning
    // all 12 to vitest still oversubscribes in practice. 8 absorbed every contention spike
    // observed in this sprint's repeated full-suite runs without a single timeout.
    maxWorkers: 8,
  },
});
