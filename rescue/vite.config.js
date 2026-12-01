import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  server: { host: '127.0.0.1', port: 6177, strictPort: true, fs: { allow: [root, '/tmp/threejs-sims-house-builder', '/tmp/ProceduralTerrains', '/C:/Users/user'] } },
  preview: { host: '127.0.0.1', port: 6178, strictPort: true },
  resolve: {
    alias: [
      { find: /^three$/, replacement: '/tmp/ww-terrain-preview/node_modules/three/build/three.module.js' },
      { find: /^three\/examples\/jsm\/(.*)$/, replacement: '/tmp/ww-terrain-preview/node_modules/three/examples/jsm/$1' },
      { find: /^three\/addons\/(.*)$/, replacement: '/tmp/ww-terrain-preview/node_modules/three/examples/jsm/$1' },
      { find: /^procedural-terrains(.*)$/, replacement: '/tmp/ww-terrain-preview/node_modules/procedural-terrains/dist$1' },
      { find: /^.*room-organizer\/three\/building-export$/, replacement: '/tmp/threejs-sims-house-builder/components/room-organizer/three/building-export.ts' },
      { find: /^.*room-organizer\/lib\/constants$/, replacement: '/tmp/threejs-sims-house-builder/components/room-organizer/lib/constants.ts' },
      { find: /^.*room-organizer\/three\/lighting$/, replacement: '/tmp/threejs-sims-house-builder/components/room-organizer/three/lighting.ts' },
      { find: /^.*room-organizer\/three\/sky$/, replacement: '/tmp/threejs-sims-house-builder/components/room-organizer/three/sky.ts' },
      { find: /^.*room-organizer\/three\/outdoor$/, replacement: '/tmp/threejs-sims-house-builder/components/room-organizer/three/outdoor.ts' },
      { find: /^.*photoreal\/buildings$/, replacement: '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/buildings.ts' },
      { find: /^.*photoreal\/pbr$/, replacement: '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/pbr.ts' },
      { find: /^.*photoreal\/grass$/, replacement: '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/grass.ts' },
    ],
  },
});
