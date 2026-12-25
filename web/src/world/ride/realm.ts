// What makes one part of the world on the ride: its light, its ground, its animals. The flight itself (index.ts) is the same everywhere.
import type { V3 } from '../math';
import type { GL, Paint, Value } from './gl';
import type { Palette } from './sky';

export type RealmId = 'clouds' | 'reef' | 'kelp' | 'deep';

/** The animal you sit on. */
export interface Carrier {
  /** A sculpted body (world/parts/forms.ts), or any name when `own`: then the realm draws it in `bodies`. */
  id: string;
  own?: boolean;
  /** What people call it: "Touch the whale". */
  name: string;
  /** Nose to tail, in the measure of the world. The first whale is 3.7. */
  size: number;
  /** How it swims: tail bend, wing or flipper beat, speed, where the fins begin (body lengths from the middle). */
  swim: readonly [number, number, number, number];
  /** 1: the tail beats sideways, as in fishes. 0: up and down, as in whales. */
  side?: number;
  /** Where you sit, -.5 tail to .5 nose. How high its back is there is measured from the body, or given for an `own` one. */
  seat: number;
  back?: number;
  /** Its middle above or below the usual height. */
  lift?: number;
}
/** An animal beside you. Each carries one part of the song: touch it and that part rises. They never leave the picture. */
export interface Friend {
  id: string; own?: boolean; name: string; size: number;
  swim: readonly [number, number, number, number];
  side?: number;
  /** Beside you: right, up, and forward (negative is ahead). A narrow phone sees about 1.1 to each side at 1.4 ahead. */
  at: V3;
  /** 0 deep, 1 warm, 2 melody, 3 sparkle. */
  part: number;
}
/** Many small ones together, flying by themselves. */
export interface Shoal { id: string; count: number; size: number; at: V3; spread: V3; speed: number; swim: readonly [number, number, number, number]; side?: number }
/** Who comes when you touch the clouds, the sand or the leaves. `leap`: out and back in an arc. `dart`: past you and away. */
export interface Guest { id: string; size: number; way: 'leap' | 'dart'; swim: readonly [number, number, number, number]; side?: number }

export interface Place {
  carrier: Carrier;
  /** One to three. The first one is the little one that rolls over when you touch it. */
  friends: Friend[];
  shoals?: Shoal[];
  guest: Guest;
  /** Under the moon. */
  night?: boolean;
  /** Four numbers for the realm's own shaders: weather, density, colour, whatever makes this song's place its own. */
  look: readonly [number, number, number, number];
  /** Colours for this song only, instead of the realm's. */
  stops?: [number, Palette][];
}

/** Everything that stands where it stands in this one picture. */
export interface Frame {
  gl: GL; use(q: Paint, vals: Record<string, Value>): void; paint: Record<string, Paint>;
  /** The uniforms every shader of the ride knows (see COMMON), plus cam, V, F and asp. Spread them into your own. */
  com: Record<string, Value>;
  /** No vertices of its own: drawArrays(TRIANGLES, 0, 3) fills the glass, or make them from gl_VertexID. */
  none: WebGLVertexArrayObject;
  time: number; dt: number; song: string; place: Place; asp: number; night: number; light: number;
  body: { C: V3; M: number[]; S: number }; friends: { C: V3; M: number[]; S: number }[];
  /** How brightly each quarter of the animal glows, and how strongly the four parts sound, 0..1. */
  lift: number[]; music: number[];
  /** 0..1: everyone gathers, everyone has darted away, everything rests, and how far a change of place has come (1 = gone). */
  near: number; away: number; rest: number; under: number;
  /** Point of the world to the glass: x in half-heights, y, and size of one unit there. */
  toGlass(w: readonly number[]): number[];
  add(): void; over(): void;
}

export interface Realm {
  id: RealmId;
  /** `sky`: all of the glass, sharp. `ground`: what is marched through (clouds, sand, leaves), drawn small and soft, premultiplied.
   *  `air`: GLSL that lights and veils the animals, see AIR. */
  sky: string; ground: string; air: string;
  /** More shaders of its own, for `bodies` and `front`. */
  more?: Record<string, [string, string]>;
  stops: [number, Palette][];
  places: Record<string, Place>;
  /** The colour you dive through on the way in, 0..1, by daylight. */
  veil: V3;
  /** How strongly the animals' own lights burn here. */
  lamps?: number;
  /** With depth, among the animals. Premultiplied colour. */
  bodies?(f: Frame): void;
  /** Over everything but the words: bubbles, rain, leaves close by. No depth. */
  front?(f: Frame): void;
}

export const NOISE = `uniform sampler2D N;
vec4 nz(vec2 u){return texture(N,u);}
vec4 nb(vec2 u){u=u*256.-.5;vec2 i=floor(u),f=u-i,a=1.-f,w0=a*a*a/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,g0=w0+w1,g1=1.-g0,h0=(i-.5+w1/g0)/256.,h1=(i+1.5+w3/g1)/256.;
 return (textureLod(N,h0,0.)*g0.x+textureLod(N,vec2(h1.x,h0.y),0.)*g1.x)*g0.y+(textureLod(N,vec2(h0.x,h1.y),0.)*g0.x+textureLod(N,h1,0.)*g1.x)*g1.y;}`;
/** T: seconds. go: how far you have flown (it starts again at 1000, so any pattern must repeat within a whole 1000). sun: towards the light.
 * top, hor, sunc, lit, shade: the palette. song: x, z, radius, strength of the ring a touch sends out. lamp: your lantern.
 * look: the four numbers of the place. snd: the four parts of the music now, deep to bright. N: noise that repeats, r and b soft, g finer, a white. */
export const COMMON = `uniform float T,go,night;uniform vec3 sun,top,hor,sunc,lit,shade,lamp;uniform vec4 song,look,snd;${NOISE}`;
/** Fills the glass: uv 0..1, p -1..1 upright with x stretched by asp. */
export const FULL = `out vec2 uv;uniform float asp;out vec2 p;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;p=(q*2.-1.)*vec2(asp,1.);gl_Position=vec4(q*2.-1.,0,1);}`;
/** The head of a `sky` or `ground` fragment shader. Its ray: normalize(vec3(p/F,-1.))*V, from cam. */
export const GLASS = `in vec2 uv,p;out vec4 o;uniform mat3 V;uniform vec3 cam;uniform float asp,F;${COMMON}\n`;
/* AIR, what `air` has to define:
 *   vec3 day(vec3 w,vec3 g,float ao);              the light that falls on a skin at w with normal g. It is multiplied with the colour of the skin.
 *   vec4 air(vec3 c,vec3 w,vec3 cam,float A);      what lies between it and you: fog, clouds, water. Premultiplied, A its own alpha.
 * It is pasted after COMMON. */
