import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include:['rescue/tests/**/*.test.ts'], environment:'jsdom', maxWorkers:1 } });
