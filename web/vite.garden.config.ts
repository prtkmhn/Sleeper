// Builds the Deep Garden as one plain script for the iPhone app's web view (no modules, so file:// works).
import { defineConfig } from 'vite';
import garden from './scripts/vite-plugin-garden';

export default defineConfig({
  plugins: [garden()],
  publicDir: false,
  build: {
    target: 'es2020',
    outDir: '../ios/Lull/GardenWeb/build',
    emptyOutDir: true,
    lib: { entry: 'src/embed.ts', formats: ['iife'], name: 'LullGardenEmbed', fileName: () => 'garden.js' },
  },
});
