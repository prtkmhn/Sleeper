/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Dependencies can be shared between worktrees. Keep the running
  // preview's optimized modules local and skip the separate garden host.
  cacheDir: '.build/vite',
  optimizeDeps: { entries: ['index.html'] },
  worker: { format: 'es' },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true },
  // the sound tests render many seconds of audio; shared CI machines can be slow
  test: { testTimeout: 60000, hookTimeout: 60000, pool: 'forks', fileParallelism: false },
});
