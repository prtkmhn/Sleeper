// ============================================================================
// Deep Garden engine for Lull. Adapted from Abyssal Garden by Maksymilian Dendura (MIT, see
// LICENSE-abyssal-garden.txt): https://github.com/Noniv/abyssal-garden
// The files in this folder are joined in name order into one module by vite-plugin-garden.ts; they
// share one scope, like the original's single-file build.
// ============================================================================
// quality level, chosen before anything is built
// ============================================================================
// LV: 0 High, 1 Medium, 2 Low. Medium and Low keep every 2nd / 4th leaf, glint and pebble and bake fewer shadows;
// Low also drops anti-aliasing and uses coarser meshes, cheaper filtering and fewer light shaft steps.
// localStorage['lull.garden'] = "level,pixels,detail". 'lull.gardenLoad' is set while the world is built: still set
// on the next visit means that load crashed the tab, so this one runs a level lower.
const mob = matchMedia('(pointer:coarse)').matches, mem = navigator.deviceMemory;
const keep = (k, v) => { try { localStorage[k] = v; } catch {} };
let SV = [], LV, bad;
try { SV = (localStorage['lull.garden'] || '').split(','); bad = localStorage['lull.gardenLoad']; } catch {}
// phones start on Low: Lull plays for hours, so battery comes first
LV = host.level != null ? host.level : SV[0] ? +SV[0] : mob ? 2 : mem <= 4 ? 2 : 1;
if (bad && LV < 2 && host.level == null) { SV = [++LV]; keep('lull.garden', LV); }
const THIN = 1 << LV, SHADOW = LV ? 2048 : 4096, AA = LV > 1 ? 1 : 4, WATER = LV > 1 ? 256 : 512, RAYN = LV > 1 ? 12 : 34;
