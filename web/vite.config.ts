/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import garden from './scripts/vite-plugin-garden';

export default defineConfig({
  plugins: [react(), garden()],
  worker: { format: 'es' },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true },
  // the sound tests render many seconds of audio; shared CI machines can be slow
  test: { testTimeout: 60000, hookTimeout: 60000, pool: 'forks', fileParallelism: false },
});
