// Timed sessions (like Endel's scenarios), "describe it" prompts and the energy curve.
// Pure functions; the Swift port (Sessions.swift) is tested against shared/fixtures.
import data from '../../../shared/sessions.json';
import { clamp, clamp01, smoothstep } from './context';
import type { LayerName, ModeSpec, SoundParams } from './types';

export interface SessionArc {
  introMinutes: number; outroMinutes: number;
  start: number; body: number; end: number;
  brightStart: number; brightEnd: number;
  tempoStart: number; tempoEnd: number;
}

export interface SessionSpec {
  id: string; name: string; tagline: string; mode: string; group: string;
  defaultMinutes: number; minMinutes: number; maxMinutes: number;
  arc: SessionArc; endChime: boolean;
  outroMode?: string; headphones?: boolean; intervals?: boolean;
  /** The Journey of Life: the music and the sea move through the eras of life as the session goes on. */
  journey?: boolean;
}

interface Keywords { id: string; words: string[] }

export const SESSIONS: SessionSpec[] = data.sessions as SessionSpec[];
export const sessionById = (id: string): SessionSpec | undefined => SESSIONS.find((s) => s.id === id);
const PROMPT = data.prompt as { sessions: Keywords[]; modes: Keywords[]; layers: Keywords[] };

export type SessionPhase = 'intro' | 'body' | 'outro' | 'done';

export interface SessionShape {
  phase: SessionPhase;
  /** 0..1 through the whole session. */
  progress: number;
  level: number;
  bright: number;
  tempo: number;
}

/** Where a session is at `elapsed` seconds of `total`: eases in, holds, then eases out. */
export function sessionShape(s: SessionSpec, elapsed: number, total: number): SessionShape {
  const a = s.arc;
  const T = Math.max(1, total);
  const t = clamp(elapsed, 0, T);
  const intro = Math.min(a.introMinutes * 60, T * 0.3);
  const outro = Math.min(a.outroMinutes * 60, T * 0.3);
  const outroAt = T - outro;
  let phase: SessionPhase = 'body';
  let level = a.body;
  let bright = 0;
  let tempo = 1;
  if (elapsed >= T) {
    phase = 'done';
    level = a.end;
    bright = a.brightEnd;
    tempo = a.tempoEnd;
  } else if (intro > 0 && t < intro) {
    phase = 'intro';
    const u = smoothstep(0, 1, t / intro);
    level = a.start + (a.body - a.start) * u;
    bright = a.brightStart * (1 - u);
    tempo = a.tempoStart + (1 - a.tempoStart) * u;
  } else if (outro > 0 && t >= outroAt) {
    phase = 'outro';
    const u = smoothstep(0, 1, (t - outroAt) / outro);
    level = a.body + (a.end - a.body) * u;
    bright = a.brightEnd * u;
    tempo = 1 + (a.tempoEnd - 1) * u;
  }
  return { phase, progress: t / T, level, bright, tempo };
}

/** Applies a session shape to what the context worked out. */
export function applyShape(p: SoundParams, sh: SessionShape): SoundParams {
  return {
    ...p,
    intensity: clamp01(p.intensity * sh.level),
    brightness: clamp01(p.brightness + sh.bright),
    density: clamp01(p.density + sh.bright * 0.5),
    tempo: p.tempo * sh.tempo,
  };
}

/** The soft-to-techno slider (Deeper Focus). t = 0 soft, 1 techno. */
export function applyTune(p: SoundParams, mode: ModeSpec, t: number): SoundParams {
  if (!mode.tune) return p;
  const u = clamp01(t);
  const layers = { ...p.layers };
  layers.pulse = clamp01(layers.pulse + 0.45 * u);
  layers.arp = clamp01(layers.arp + 0.25 * u);
  layers.pad = clamp01(layers.pad * (1 - 0.35 * u));
  return {
    ...p,
    layers,
    tempo: p.tempo * (1 + 0.65 * u),
    brightness: clamp01(p.brightness + 0.15 * u),
    density: clamp01(p.density + 0.15 * u),
  };
}

/** Adds extra layers (from a prompt, or the Nature mixer) on top of the mode's own. */
export function applyLayerAdds(p: SoundParams, adds: Partial<Record<LayerName, number>>): SoundParams {
  const layers = { ...p.layers };
  let changed = false;
  for (const k of Object.keys(adds) as LayerName[]) {
    const v = adds[k] ?? 0;
    if (v === 0) continue;
    layers[k] = clamp01(layers[k] + v);
    changed = true;
  }
  return changed ? { ...p, layers } : p;
}

export interface PromptResult {
  sessionId: string | null;
  modeId: string;
  minutes: number | null;
  layers: Partial<Record<LayerName, number>>;
  label: string;
}

const UNIT = /(\d+(?:\.\d+)?)\s*(hours|hour|hrs|hr|h|minutes|minute|mins|min|m)\b/;

function best(list: Keywords[], tokens: string[]): { id: string | null; score: number } {
  let id: string | null = null;
  let score = 0;
  for (const k of list) {
    let n = 0;
    for (const t of tokens) if (k.words.includes(t)) n++;
    if (n > score) { score = n; id = k.id; }
  }
  return { id, score };
}

/** Turns "calm rainy reading for 45 min" into a session, a mode and extra layers. All on the device. */
export function parsePrompt(text: string): PromptResult {
  const low = text.toLowerCase();
  const tokens = low.replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t.length > 0);
  let minutes: number | null = null;
  const m = UNIT.exec(low);
  if (m) {
    const n = parseFloat(m[1]);
    const raw = m[2].startsWith('h') ? n * 60 : n;
    minutes = Math.round(clamp(raw, 5, 240));
  }
  const s = best(PROMPT.sessions, tokens);
  let modeId = 'relax';
  let sessionId: string | null = null;
  if (s.id) {
    sessionId = s.id;
    modeId = sessionById(s.id)?.mode ?? 'relax';
  } else {
    const md = best(PROMPT.modes, tokens);
    if (md.id) modeId = md.id;
  }
  const layers: Partial<Record<LayerName, number>> = {};
  for (const k of PROMPT.layers) {
    if (tokens.some((t) => k.words.includes(t))) layers[k.id as LayerName] = 0.35;
  }
  const trimmed = text.trim().replace(/\s+/g, ' ').slice(0, 40);
  const label = trimmed.length ? trimmed[0].toUpperCase() + trimmed.slice(1) : 'Your session';
  return { sessionId, modeId, minutes, layers, label };
}

/**
 * A typical day's energy, 0..1: lowest before dawn, a late-morning lift,
 * the after-lunch dip, a second wind, then down into the night. Shifts with sunrise.
 */
export function energyAt(hour: number, sunrise = 6.5): number {
  const low = sunrise - 2.5;
  const x = ((((hour - low) % 24) + 24) % 24);
  let e = 0.5 - 0.42 * Math.cos((2 * Math.PI * x) / 24);
  e += 0.14 * Math.exp(-((x - 6.5) ** 2) / (2 * 1.6 * 1.6));
  e -= 0.16 * Math.exp(-((x - 10.5) ** 2) / (2 * 1.1 * 1.1));
  e -= 0.12 * smoothstep(15, 19, x);
  return clamp01(e);
}

export type EnergyTrend = 'rising' | 'falling' | 'steady';

export function energyTrend(hour: number, sunrise = 6.5): EnergyTrend {
  const d = energyAt(hour + 0.25, sunrise) - energyAt(hour, sunrise);
  if (d > 0.005) return 'rising';
  if (d < -0.005) return 'falling';
  return 'steady';
}
