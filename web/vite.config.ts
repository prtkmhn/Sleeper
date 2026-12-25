/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export default defineConfig({
  plugins: [react(), {
    name: 'lull-offline-shell',
    apply: 'build',
    async writeBundle({ dir }, bundle) {
      // The first page load predates service worker control. Include lazy sea
      // code, the letters and audio workers as well as the page, but never preload music.
      if (!dir) return;
      const files = Object.keys(bundle).filter(file => /\.(css|js|woff2)$/.test(file)).sort();
      const worker = join(dir, 'sw.js');
      const source = await readFile(worker, 'utf8');
      await writeFile(worker, source.replace('/* shell */ []', JSON.stringify(files.map(file => '/' + file))));
    },
  }],
  // Dependencies can be shared between worktrees. Keep the running
  // preview's optimized modules local and skip the separate garden host.
  cacheDir: '.build/vite',
  optimizeDeps: { entries: ['index.html'] },
  worker: { format: 'es' },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true },
  // the sound tests render many seconds of audio; shared CI machines can be slow
  test: { testTimeout: 60000, hookTimeout: 60000, pool: 'forks', fileParallelism: false, setupFiles: ['src/test-setup.ts'] },
});
