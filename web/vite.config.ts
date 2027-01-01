import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

// Lists every built file in the service worker, then adds the Phase 0 test,
// which has its own.
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    closeBundle() {
      const dist = join(import.meta.dirname, 'dist');
      const files: Record<string, string> = {};
      for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const path = join(entry.parentPath, entry.name);
        const hash = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 10);
        const served = path.slice(dist.length);
        files[served === '/index.html' ? '/' : served] = hash;
      }
      const worker = readFileSync(join(import.meta.dirname, 'src/sw.js'), 'utf8');
      writeFileSync(join(dist, 'sw.js'), worker.replace('__FILES__', JSON.stringify(files)));
      cpSync(join(import.meta.dirname, 'phase0'), join(dist, 'phase0'), { recursive: true });
    },
  };
}

export default defineConfig({ plugins: [react(), offline()], build: { rollupOptions: { input: ['index.html', 'remote.html'] } } });
