// The sea is the mix. Every sound has a body in the water, and is as large there as it is loud: rain opens rings on the skin of the sea,
// waves lift it, wind runs over it, the bass moves the light on the floor. This is what each of them is now, how it gets there, and where
// it lies on the glass; how the small ones are drawn stands in bodies.ts. Nothing jumps, and a sound at 0 is gone.
import { SOFT } from '../../core/mix';
import type { WeatherCondition } from '../../core/types';
import type { V3 } from '../math';
import { clamp, ease, mix, type Palette } from '../ride/sky';
import { type SeaMix, SOUND_IDS, SOUND_NAME, type SoundId, toFader, toThing } from './heard';
import type { Home } from './layers';
import { swap } from './swap';
import type { Thing } from './view';

// ---------------------------------------------------------------- what the shaders of the sea are told
/** For the end of SEA (water.ts): from here on the water moves as the weather has it.
 *  `wx`: rain, wind, how high the waves go (1 as ever), snow. `wy`: metres the wind has blown so far, the pulse of the bass, how far a breath has moved the water (-1..1), nothing.
 *  `wz`: the light of the fire, how much wider the lantern shines, how bare the floor still is (the first ages of life), the light in far clouds. */
export const STIR = `uniform vec4 wx,wy,wz;
vec3 dice3(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yxz+33.33);return fract((a.xxy+a.yzz)*a.zyx);}
// Where drops have just fallen: rings that open and are gone, and flakes that lie down and melt. xy: how the skin tilts there, z: its light.
vec3 rainOn(vec2 q,float far){vec3 s=vec3(0.);float px=far*.0030;if(wx.x+wx.w<.01||far>46.)return s;
 for(int i=0;i<3;i++){float k=float(i),c=i==0?.32:i==1?.5:.8;vec2 u=q/c+vec2(.37,.61)*k,b=mod(floor(u),1000./c);vec3 h=dice3(b+k*7.3);float t=T*(.50+.24*h.z)+h.x*9.,n=floor(t),a=t-n;vec3 g=dice3(b*1.7+n*.913+k*3.1);vec2 d=(fract(u)-.32-.36*g.xy)*c;
  float l=length(d)+1e-4,w=.008+.020*c*a+px,e=smoothstep(0.,.06,a)*(1.-a)*(1.-a),r=.31*c*pow(a,.62),x=(l-r)/w,y=(l-r*.52)/w,on=step(g.z,.10+.52*wx.x)*min(1.,.25+wx.x*1.2)*smoothstep(0.,.15,wx.x);
  float p=exp(-x*x)+.4*exp(-y*y)-.55*exp(-(x+1.7)*(x+1.7))+.7*exp(-l*l/(c*c*.0036))*smoothstep(.35,0.,a);s+=vec3(d/l*x*exp(-x*x)*1.3,p)*e*on*min(1.,.032/w);
  if(wx.w>.01){float m=.045*c+px;s.z+=.75*exp(-l*l/(m*m))*sin(3.1416*a)*step(g.z,.55*wx.w);}}
 return s*smoothstep(46.,9.,far);}
// Higher waves push more, wind bends what grows its own way, and a breath carries everything out and in again. Wind makes the small waves run, all one way.
vec2 stirred(vec2 q){return surge(q)*(.45+.55*wx.z)+vec2(wy.z*1.7+.62*min(1.6,wx.y)*(.9+.5*sin(T*.9-dot(q,vec2(.119381,.163363)))),0.);}
float running(vec2 u){float s=swell(u)*wx.z;if(wx.y>.01){vec2 v=u-vec2(.62,.78)*wy.x;s+=min(1.4,wx.y)*(.50*(nz(vec2(v.x*.78-v.y*.62,v.x*.62+v.y*.78)*vec2(.055,.300)).r-.5)+.26*(nz(v*vec2(.390,.330)).g-.5));}return s;}
#define surge stirred
#define swell running
`;
/** For AIR, after dapple: higher waves gather more light on the floor, and the shade of a gust goes over it. */
export const GUST = `float dappled(vec2 q,float far){return dapple(q,far)*(.35+.65*wx.z);}
float gusty(vec2 q){float r=roll(q);if(wx.y>.01)r+=min(1.,wx.y)*4.2*(nz((q-vec2(.62,.78)*wy.x*2.6)*.018).g-.5);return r;}
#define dapple dappled
#define roll gusty
`;
/** What only one part of the sea shows: rain on its skin from below and from above; the bass, the fire and the first ages on its floor. The shaders are written elsewhere
 *  and change there; when a line that is needed here is gone, this says so at once. */
const LAID: Record<string, [string, string][]> = {
  sky: [['vec3 rr=normalize(r+vec3(kx*.30,kz*.10,0.)*f);', 'vec3 dz=rainOn(w,t);if(dz.z>0.){vec2 l=inward(dz.xy);kx+=l.x*1.3;kz+=l.y*1.5;}vec3 rr=normalize(r+vec3(kx*.30,kz*.10,0.)*f);'],
    ['win=smoothstep(.22,.50,y+', 'win=smoothstep(.22,.50,y+.13*wy.z+'], ['g+=sunc*(pow(dd,22.)*.22', 'g+=(lit*(.55+.5*night)+top*.30+sunc*.12)*dz.z*sqrt(f);g+=sunc*(pow(dd,22.)*.22']],
  // The sea from above, and the wind on it.
  dome: [['s*=.70+.30*win;', 's*=.70+.30*win+.45*min(1.4,wx.y);vec3 rn=rainOn(q,t);s+=rn.xy*.55;'], ['c=mix(c,(lit*.80+shade*.30)*(.6+.4*dark),white*.92);', 'c=mix(c,(lit*.80+shade*.30)*(.6+.4*dark),white*.92);c+=(lit*.40+top*.25)*rn.z*.55;']],
  floor: [['exp(-dot(L,L)*.22);', `exp(-dot(L,L)*.22);
 // The bass is a slow wave of light that runs out over the floor; the fire in your lantern lies on it.
 if(wy.y>.005){float b=.5+.5*sin(length(w.xz+vec2(0.,1.5))*.55-T*1.05+2.*nz(q*.012).r);c+=al*mix(sunc,lit,.5)*wy.y*(.15+1.9*b*b*b)*exp(-far*.045);}
 if(wz.x+wz.y>.005)c+=al*vec3(1.,.56,.20)*(wz.x*.85*exp(-dot(L,L)*.070)+wz.y*.55*exp(-dot(L,L)*.10));`],
    ['vec3 al=mix(a,b,k);', 'vec3 al=mix(a,b,k);if(wz.z>.005){vec3 m=mix(vec3(.20,.18,.16),vec3(.50,.45,.38),nz(q*.047).r*.6+nz(q*.310).g*.4);al=mix(al,m*(.75+.5*nz(q*.900).b),wz.z);}']],
};
export const rained = (shaders: Record<string, [string, string]>): Record<string, [string, string]> =>
  Object.fromEntries(Object.entries(shaders).map(([name, [vs, fs]]) => [name, [vs, LAID[name] ? swap(fs, ...LAID[name]) : fs]]));

// ---------------------------------------------------------------- how loud, and so how large, each of them is now
export type Real = 'rain' | 'wind' | 'thunder' | 'snow' | 'fog' | 'dim';
/** What the sky over your own house does to this one, gently. */
export const REAL: Record<WeatherCondition, Partial<Record<Real, number>>> = {
  clear: {}, cloudy: { dim: .45 }, rain: { rain: .75, dim: .65 }, storm: { rain: 1.2, wind: .9, thunder: .55, dim: 1 }, snow: { snow: 1, dim: .35 }, fog: { fog: 1, dim: .4 },
};
/** A finger is answered with four tenths of the way in the first tenth of a second; a fader takes its time. */
const QUICK = 5.2, SLOW = 1.8, MINE = 1.4;
const NONE = Object.fromEntries(SOUND_IDS.map((id) => [id, 0])) as Record<SoundId, number>;
const isMusic = (id: SoundId) => id === 'melody' || id === 'bass' || id === 'rhythm';
/** Below this nobody sees it, and nothing is drawn. */
export const FAINT = .012;

/** How high the waves go: as ever where every song starts, nearly glass without them. */
export const waveOf = (level: number) => level < .4 ? mix(.60, 1, level / .4) : 1 + (level - .4) * .58;
/** One far roll of thunder: the light in the clouds rises slowly, falls, rises once more, and is gone after seven seconds. */
export const rollOf = (t: number) => t < 0 || t > 7 ? 0 : ease(t / 1.3) * (1 - ease((t - 1.2) / 2.2)) + .55 * ease((t - 1.9) / 1.2) * (1 - ease((t - 3) / 4));

export interface Now { /** The four parts of the music as they sound, deep to bright. */ music: readonly number[]; beat?: number; /** 0..1 a breath leads the sea, and where it is. */ calm: number; breath: number }
export class Weather {
  /** Each sound as it is seen now, 0..2. */
  readonly v = { ...NONE };
  readonly real: Record<Real, number> = { rain: 0, wind: 0, thunder: 0, snow: 0, fog: 0, dim: 0 };
  warm = .5;
  /** Metres the wind has blown; the beat, counted on; how the light in far clouds stands, and where. */
  blown = 0; beat = 0; flash = 0; side = .4;
  /** The tune of the last four seconds, the newest first. */
  readonly tune = new Float32Array(16);
  private level = { ...NONE }; private rest: SeaMix['rest'] = {}; private nature = 1; private music = 1; private warmTo = .5; private known = false;
  private mine = new Map<SoundId, { v: number; until: number }>();
  private sky: Partial<Record<Real, number>> = {}; private gust = 0; private night = 0; private dusk = 0;
  private time = 0; private low = .3; private roll = 99; private wait = 5; private heard = 0;

  /** The mix as it is. The very first one is simply there. */
  set(now: SeaMix): void {
    Object.assign(this.level, now.level); this.rest = now.rest; this.nature = now.nature; this.music = now.music; this.warmTo = now.warmth;
    if (this.known) return;
    this.known = true; this.warm = now.warmth; for (const id of SOUND_IDS) this.v[id] = this.goal(id);
  }
  /** A finger pulls one: the picture is on its way before the sound is. */
  pull(id: SoundId, level: number): void { this.mine.set(id, { v: clamp(level, 0, 2), until: this.time + MINE }); }
  /** The weather outside, and how much of a night it is, 0..1. */
  outside(c: WeatherCondition | undefined, night: number, gust = 0): void { this.sky = c ? REAL[c] : {}; this.night = night; this.gust = gust; }
  /** Where it stands, 0..2 with 1 as the song is written, a finger first. */
  at(id: SoundId): number { return this.mine.get(id)?.v ?? (isMusic(id) ? this.level[id] : toThing(this.level[id], this.rest[id] ?? SOFT)); }
  /** How much of it is to be seen: a song starts softly, and above that it opens up faster than the fader goes. */
  private goal(id: SoundId): number {
    const m = this.mine.get(id); if (isMusic(id)) return clamp((m?.v ?? this.level[id]) * this.music, 0, 2);
    const v = m ? toFader(m.v, this.rest[id] ?? SOFT) : this.level[id]; return clamp((v + Math.max(0, v - SOFT)) * (m ? Math.max(this.nature, .3) : this.nature), 0, 2);
  }
  /** What you see of it: what the song has, or what the sky outside does. */
  seen(id: SoundId): number { return id === 'rain' || id === 'wind' || id === 'thunder' ? Math.max(this.v[id], this.real[id]) : this.v[id]; }

  step(dt: number, now: Now): void {
    this.time += dt;
    for (const id of SOUND_IDS) {
      const m = this.mine.get(id); if (m && this.time > m.until) this.mine.delete(id);
      const to = this.goal(id), v = this.v[id] + (to - this.v[id]) * (1 - Math.exp(-dt * (m ? QUICK : SLOW))); this.v[id] = Math.abs(to - v) < .004 ? to : v;
    }
    const slow = 1 - Math.exp(-dt * .5);
    for (const k of Object.keys(this.real) as Real[]) { const to = k === 'wind' ? Math.max(this.sky.wind ?? 0, this.gust) : this.sky[k] ?? 0, v = this.real[k] + (to - this.real[k]) * slow; this.real[k] = Math.abs(to - v) < .004 ? to : v; }
    this.warm += (this.warmTo - this.warm) * (1 - Math.exp(-dt * SLOW)); this.dusk += (this.night - this.dusk) * slow;
    this.blown = (this.blown + dt * 2.6 * Math.min(1.6, this.seen('wind'))) % 1000;
    const strong = now.music[0] || .28 + .12 * Math.sin(this.time * .5); this.low += (strong - this.low) * (1 - Math.exp(-dt * (strong > this.low ? 3 : 1.1)));
    this.beat = now.beat === undefined ? this.beat + dt * .8 : now.beat;
    // A tune is remembered in quarters of a second, so it can run through a shoal from the first fish to the last.
    if ((this.heard += dt) > .25) { this.heard %= .25; this.tune.copyWithin(1, 0); this.tune[0] = clamp(.5 * (now.music[2] ?? 0) + .35 * (now.music[1] ?? 0) + .3 * (now.music[3] ?? 0)); }
    this.breath = now.calm * (now.breath * 2 - 1); this.wider = now.calm * now.breath;
    const far = this.seen('thunder');
    if (far > FAINT) { this.roll += dt; if (this.roll > 7 && (this.wait -= dt) < 0) { this.roll = 0; this.wait = 4 + 9 * ((this.time * .618) % 1) * (1.4 - .5 * far); this.side = ((this.time * 1.37) % 1) * 1.3 - .65; } this.flash = rollOf(this.roll) * Math.min(1, .35 + .5 * far) * Math.min(1, far * 8); } else { this.flash = 0; this.roll = 99; this.wait = 1.2; }
  }
  /** -1 breathed out .. 1 breathed in, 0 while nobody breathes with the sea. */
  breath = 0;
  /** 0..1, how much wider the lantern shines. */
  wider = 0;
  /** How far the wind bends whoever sits upright and looks this way, to the right. The gusts come and go. */
  leans(way: number): number { return .11 * Math.min(1.6, this.seen('wind')) * (.7 + .3 * Math.sin(this.time * .9)) * (.62 * Math.cos(way) + .78 * Math.sin(way)); }
  /** Lets it thunder now, for a picture. */
  rumble(): void { this.roll = 1.1; }

  /** For the shaders of the sea. */
  told(bare = 0): { wx: number[]; wy: number[]; wz: number[] } {
    const fire = this.v.fire;
    return {
      wx: [Math.min(1.6, this.seen('rain')), Math.min(1.6, this.seen('wind')), waveOf(this.v.waves) + .30 * this.real.wind, this.real.snow],
      wy: [this.blown, .70 * this.v.bass * clamp(.15 + 1.1 * this.low), this.breath, 0],
      wz: [fire * (1.15 + .12 * Math.sin(this.time * 5.1) + .08 * Math.sin(this.time * 8.3)), this.wider, bare, this.flash],
    };
  }
  /** The clouds over the sea (above.ts): more of them and heavier when it is dull outside or it rains, lower in fog. */
  clouds(own: readonly number[]): number[] { const dull = clamp(this.real.dim * .8 + .30 * this.seen('rain') + .35 * this.seen('thunder')); return [own[0] * (1 + .15 * dull), own[1] - .20 * dull, own[2] + .5 * Math.min(1, this.seen('wind')) - 2 * this.real.fog, own[3]]; }
  /** The colour of all light: warm or clear, under clouds, in a breath, at night. `airy`: how far you are out of the water, where it is bright enough already. */
  light(P: Palette, airy = 0): Palette {
    const w = (this.warm - .5) * 2, dim = Math.min(1, this.real.dim + .28 * this.v.rain + .22 * this.v.thunder), wide = this.breath * (1 - .65 * airy), open = 1 + .25 * wide, glow = .10 * this.flash, hum = 1 + .10 * this.v.deepHum * Math.sin(this.time * .42), dark = (1 - .16 * this.dusk) * (1 - .13 * this.v.crickets);
    const sun = [(1 + .15 * w) * (1 - .34 * dim), (1 + .02 * w) * (1 - .30 * dim), (1 - .25 * w) * (1 - .24 * dim)], air = [(1 + .12 * w) * (1 - .20 * dim), (1 + .01 * w) * (1 - .14 * dim), (1 - .10 * w) * (1 - .10 * dim)];
    const by = (c: V3, k: number[], n: number, add = 0): V3 => [c[0] * k[0] * n + add * .8, c[1] * k[1] * n + add * .9, c[2] * k[2] * n + add];
    return { sunc: by(P.sunc, sun, open * dark), lit: by(P.lit, sun, open * dark, glow), top: by(P.top, air, (1 + .17 * wide) * dark, glow * 1.4), hor: by(P.hor, air, (1 + .10 * wide) * hum), shade: by(P.shade, air, 2 - hum) };
  }
}

// ---------------------------------------------------------------- where they lie on the glass, so that a word can stand there and a finger can pull
/** Points of a phone a name needs; what stays free above and below; and how many there are at a time. */
export const ROOM = [132, 62] as const, FREE = { top: 60, low: 190 } as const, MOST = 8;
/** What matters in a place, whether it sounds or not. */
const HERE: Record<Home, readonly SoundId[]> = {
  kelp: ['rain', 'waves', 'melody', 'bass', 'wind', 'rhythm'], reef: ['waves', 'rain', 'melody', 'bass', 'reef', 'rhythm'], sky: ['wind', 'rain', 'melody', 'bass', 'thunder', 'gulls'],
  deep: ['deepHum', 'melody', 'bass', 'whaleSong', 'softHush', 'rhythm'], ice: ['deepHum', 'melody', 'bass', 'wind', 'softHush', 'rhythm'], fire: ['fire', 'melody', 'bass', 'deepHum', 'stream', 'rhythm'],
};
/** Where each of them is by itself, -1..1. */
const SPOT: Record<SoundId, readonly [number, number]> = {
  rain: [.40, .68], waves: [-.40, .50], thunder: [-.44, .79], wind: [-.56, .28], melody: [.46, .11], bass: [-.50, -.46], rhythm: [.56, -.28], fire: [.46, -.06], crickets: [-.56, -.18], birds: [.06, .82], gulls: [.56, .82],
  stream: [.58, -.46], reef: [-.56, -.32], whaleSong: [-.30, .16], whaleClicks: [.54, .30], deepHum: [.10, .38], softHush: [-.36, .62], vinyl: [.56, .48],
};
export const spotOf = (id: SoundId) => SPOT[id];
/** The names that are shown now: those of this place first, then whatever is turned up. `had`: a name that is there stays until its sound is really gone. */
export function chosen(home: Home, at: (id: SoundId) => number, had: readonly SoundId[] = []): SoundId[] {
  const own = HERE[home], more = SOUND_IDS.filter((id) => !own.includes(id) && at(id) > (had.includes(id) ? .01 : .05)).sort((a, b) => at(b) - at(a));
  return [...own, ...more].slice(0, MOST);
}
/** Something nobody may lie over: its middle, and half its width and height, in points of the glass. */
export type Box = readonly [x: number, y: number, w: number, h: number];
const lies = (x: number, y: number, b: Box, room = 0) => Math.abs(x - b[0]) < ROOM[0] / 2 + b[2] - room && Math.abs(y - b[1]) < ROOM[1] / 2 + b[3] - room;
/** Gives everybody a place of its own, as near as can be to where it is, and leaves those alone who already have one. In points of the glass. */
export function layOut(ids: readonly SoundId[], w: number, h: number, taken: readonly Box[], had: ReadonlyMap<SoundId, readonly [number, number]> = new Map()): Map<SoundId, [number, number]> {
  const out = new Map<SoundId, [number, number]>(), [rw, rh] = ROOM, x0 = Math.min(w / 2, rw / 2), y0 = FREE.top + rh / 2, y1 = h - FREE.low - rh / 2;
  const free = (x: number, y: number, room = 0) => x >= x0 && x <= w - x0 && y >= y0 && y <= y1 && !taken.some((b) => lies(x, y, b, room)) && [...out.values()].every(([a, b]) => Math.abs(a - x) >= rw || Math.abs(b - y) >= rh);
  for (const id of ids) { const p = had.get(id); if (p && free(p[0], p[1], NEAR)) out.set(id, [p[0], p[1]]); }
  for (const id of ids) {
    if (out.has(id)) continue;
    const [sx, sy] = SPOT[id], x = clamp((1 + sx) * w / 2, x0, w - x0), y = clamp((1 - sy) * h / 2, y0, Math.max(y0, y1));
    let best: [number, number] | undefined, least = 1e9;
    if (free(x, y)) best = [x, y]; else for (let a = x0; a <= w - x0 + .5; a += Math.max(6, (w - 2 * x0) / 24)) for (let b = y0; b <= y1; b += 8) { const d = Math.hypot(a - x, (b - y) * 1.3); if (d < least && free(a, b)) { least = d; best = [a, b]; } }
    if (best) out.set(id, best);
  }
  return out;
}
/** So far you or the sun may reach into the place of a name before it moves: nothing trembles at the edge. */
const NEAR = 12;
/** The names on the glass from picture to picture: they glide to a new place, they never jump. */
export class Names {
  private at = new Map<SoundId, [number, number]>(); private to = new Map<SoundId, [number, number]>(); private ids: SoundId[] = []; private next: SoundId[] = []; private key = ''; private wait = 0; private made = new Map<SoundId, { -readonly [K in keyof Thing]: Thing[K] }>();
  list: Thing[] = [];
  step(dt: number, w: Weather, home: Home, [W, H]: readonly [number, number], taken: readonly Box[]): void {
    // Who is there is asked a few times a second; where they are, for every picture.
    if ((this.wait -= dt) <= 0) { this.wait = .2; this.next = chosen(home, (id) => w.at(id), this.ids); }
    const ids = this.next, key = ids.join() + W + '.' + H, off = [...this.to.values()].some(([x, y]) => taken.some((b) => lies(x, y, b, NEAR)));
    if (key !== this.key || off) { this.key = key; this.ids = ids; this.to = layOut(ids, W, H, taken, this.to); }
    this.list.length = 0;
    for (const id of ids) {
      const to = this.to.get(id); if (!to) continue;
      let p = this.at.get(id); if (!p) this.at.set(id, p = [...to]); const k = 1 - Math.exp(-dt * 3); p[0] += (to[0] - p[0]) * k; p[1] += (to[1] - p[1]) * k;
      let t = this.made.get(id); if (!t) this.made.set(id, t = { id, name: SOUND_NAME[id], x: 0, y: 0, r: 0, on: true, level: 0 });
      t.x = p[0] / W * 2 - 1; t.y = 1 - p[1] / H * 2; t.r = ROOM[0] / W; t.level = w.at(id); this.list.push(t);
    }
    for (const id of this.at.keys()) if (!ids.includes(id)) this.at.delete(id);
  }
}
