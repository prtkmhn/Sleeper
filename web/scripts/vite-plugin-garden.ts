// Joins src/garden/engine/*.js (adapted from Abyssal Garden, MIT, see the LICENSE file there) into one ES module,
// `virtual:garden-engine`, whose default export builds the underwater world on a canvas. The engine files share one
// scope inside an async function, as in the original's single-file build. In production the WGSL inside /*wgsl*/
// literals is squeezed the same way the original's build.mjs does.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const ID = 'virtual:garden-engine';
const RID = '\0' + ID;

export const minWgsl = (s: string): string =>
  s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').replace(/ ?([{}()[\];,:=+\-*/<>&|!%@]) ?/g, '$1').trim();

export function joinEngine(dir: string, minify: boolean): string {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
  let js = files.map((f) => `// ---- ${f}\n` + readFileSync(path.join(dir, f), 'utf8')).join('\n');
  if (minify) js = js.replace(/\/\*wgsl\*\/`([^`]*)`/g, (_, w: string) => '`' + minWgsl(w) + '`');
  return `/* Deep Garden engine: adapted from Abyssal Garden by Maksymilian Dendura, MIT license. */\n` +
    `export default async function createGarden(canvas, host) {\n${js}\n}\n`;
}

export default function garden(): Plugin {
  let dir = '', minify = false;
  return {
    name: 'lull-garden-engine',
    configResolved(c) { dir = path.resolve(c.root, 'src/garden/engine'); minify = c.command === 'build'; },
    resolveId(id) { return id === ID ? RID : null; },
    load(id) {
      if (id !== RID) return null;
      for (const f of readdirSync(dir)) this.addWatchFile(path.join(dir, f));
      return joinEngine(dir, minify);
    },
  };
}
