import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import garden from './scripts/vite-plugin-garden';

export default defineConfig({
  plugins: [react(), garden()],
  worker: { format: 'es' },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true },
});
