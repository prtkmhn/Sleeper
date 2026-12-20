// What an animal feels like doing: roam, come and look at you, or rest. Energy runs down as it swims and fills
// up while it rests, so a group that has been busy slows down and drifts for a while before it wanders again.

export type Mood = 'roam' | 'curious' | 'rest';
export interface Mind { mood: Mood; t: number; energy: number }

export function newMind(r: () => number): Mind {
  return { mood: 'roam', t: 8 + r() * 14, energy: 0.55 + r() * 0.45 };
}

/** Ticks one animal's needs by dt seconds. effort is how hard it is swimming (1 normal). True when the mood changed. */
export function think(m: Mind, dt: number, r: () => number, effort = 1): boolean {
  m.t -= dt;
  if (m.mood === 'rest') m.energy = Math.min(1, m.energy + dt / 30);
  else m.energy = Math.max(0, m.energy - (dt * effort) / 150);
  const tired = m.energy < 0.25 && m.mood !== 'rest';
  if (m.t > 0 && !tired) return false;
  const was = m.mood;
  if (tired) { m.mood = 'rest'; m.t = 20 + r() * 15; }
  else if (was === 'rest' && m.energy < 0.9) { m.t = 5; return false; }
  else if (was === 'curious') { m.mood = 'roam'; m.t = 15 + r() * 20; }
  else { m.mood = r() < 0.4 ? 'curious' : 'roam'; m.t = m.mood === 'curious' ? 10 + r() * 8 : 12 + r() * 18; }
  return m.mood !== was;
}
