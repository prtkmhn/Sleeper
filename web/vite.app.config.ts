// Builds the whole web app into the iPhone app. The recorded instruments are left out: the app already carries
// them once, next to this folder (see LullFiles in ios/Lull/Web/LullWeb.swift).
import { rmSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vite';
import web from './vite.config';

const outDir = '../ios/Lull/GardenWeb/app';

export default mergeConfig(web, defineConfig({
  build: { outDir, emptyOutDir: true, sourcemap: false },
  plugins: [{ name: 'one-copy-of-samples', closeBundle: () => rmSync(`${outDir}/samples`, { recursive: true, force: true }) }],
}));
