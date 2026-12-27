// Everything small that motion leaves behind: bubbles or mist from the tips of the fins, sand that lifts when you fly low,
// the splash of a leap, and the light around somebody who joins you. A fixed number of them, moved here and drawn in one call.
import type { GL, Paint, Value } from './gl';
import { use } from './gl';

/** Ring: a clear bubble. Puff: soft, it grows and thins out. Spark: a point of light. */
export type Bit = 'ring' | 'puff' | 'spark';
/** What the fins of an animal leave behind in this place. */
export interface Trail { bit: Bit; c: readonly [number, number, number]; size: number; /** Seconds. */ life: number; /** Metres a second upwards. */ rise: number; /** How strongly it covers what is behind it: 0 light, 1 paint. */ solid?: number }
interface One { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; t: number; life: number; bit: number; seed: number; c: readonly [number, number, number]; solid: number; bright: number }

const MOST = 220, STRIDE = 12, KIND: Record<Bit, number> = { ring: 0, puff: 1, spark: 2 };
const VS = `layout(location=0) in vec4 a;layout(location=1) in vec4 b;layout(location=2) in vec4 d;uniform vec3 cam;uniform mat3 V;uniform vec3 tint;uniform float F,asp,focus,blur,least;out vec2 q;out vec4 c;out float kind,seed;
void main(){vec3 v=V*(a.xyz-cam);float z=max(.3,-v.z),r=max(least,a.w*F/z),R=r+blur*abs(1./z-1./focus);q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;kind=b.y;seed=b.z;
 float k=b.x*min(1.,r*r/(R*R)*(kind>.5&&kind<1.5?1.:2.2))*smoothstep(.35,1.2,-v.z);c=vec4(d.rgb*(kind>1.5?vec3(1.):tint)*k,k*d.a);vec2 p=v.xy/z*F+q*R;gl_Position=vec4(p.x/asp,p.y,0.,-v.z>.3?1.:-1.);}`;
const FS = `in vec2 q;in vec4 c;in float kind,seed;out vec4 o;void main(){float d=length(q),s;if(d>1.)discard;
 if(kind<.5){
  vec2 p=q*vec2(.95,1.+.14*seed);p.x+=.12*p.y*p.y*sin(seed*8.);
  float u=length(p),edge=smoothstep(.65,.96,u)*(1.-smoothstep(.90,1.,u));
  float glint=max(0.,dot(p,vec2(-.48,.88)));
  s=edge*(.033+.52*glint*glint+.096*max(0.,-p.y))+.026*(1.-smoothstep(.64,.98,u));
  s+=.72*smoothstep(.20,.0,length(p-vec2(-.35,.56)))+.18*smoothstep(.28,.0,length(p-vec2(.30,-.59)));
 }
 else if(kind<1.5){s=1.-d;s*=s*(3.-2.*s);}
 else s=exp(-d*d*7.)*1.1-.001;o=c*max(s,0.);}`;
export const SPRAY: [string, string] = [VS, FS];

export class Spray {
  private all: One[] = [];
  private data = new Float32Array(MOST * STRIDE);
  private buffer: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  constructor(private gl: GL) {
    this.buffer = gl.createBuffer()!; this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
  }
  get count(): number { return this.all.length; }
  add(from: Trail, at: readonly number[], go: readonly number[] = [0, 0, 0], big = 1, bright = 1): void {
    if (this.all.length >= MOST) this.all.shift();
    const r = Math.random;
    this.all.push({ x: at[0], y: at[1], z: at[2], vx: go[0], vy: go[1] + from.rise * (.6 + .8 * r()), vz: go[2], size: from.size * big * (.32 + 1.1 * r() ** 4), t: 0, life: from.life * (.7 + .6 * r()), bit: KIND[from.bit], seed: r(), c: from.c, solid: from.solid ?? 0, bright });
  }
  /** Many at once, out of one point. */
  burst(from: Trail, at: readonly number[], n: number, push: number, up = 0, big = 1, bright = 1): void {
    // Mist comes up over a wide patch: all of it in one point would be a white hole in the picture.
    const wide = from.bit === 'puff' ? .12 + .22 * push : .12;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, h = Math.random() * 2 - 1, r = Math.sqrt(1 - h * h), k = push * (.25 + .75 * Math.random());
      this.add(from, [at[0] + r * Math.cos(a) * wide, at[1] + h * wide * .67, at[2] + r * Math.sin(a) * wide], [r * Math.cos(a) * k, h * k * .6 + up * (.4 + .6 * Math.random()), r * Math.sin(a) * k], big, bright);
    }
  }
  /** The world comes towards you at `speed`, and everything in it slows down in the water. */
  step(dt: number, speed: number): void {
    const slow = Math.exp(-dt * 1.7);
    let n = 0;
    for (const b of this.all) {
      b.t += dt;
      if (b.t > b.life || b.z > 7) continue;
      const lift = b.vy > .25 ? .25 + (b.vy - .25) * slow : b.vy;
      b.vx *= slow; b.vz *= slow; b.vy = b.vy < 0 ? b.vy * slow : lift;
      b.x += dt * (b.vx + (b.bit === 0 ? .16 * Math.sin(b.t * 7 + b.seed * 20) : .03 * Math.sin(b.t * 1.7 + b.seed * 20)));
      b.y += dt * b.vy; b.z += dt * (b.vz + speed);
      this.all[n++] = b;
    }
    this.all.length = n;
  }
  /** Where you can turn: you have moved so far to the right and back, and turned by `by`; all of it stays where it was. */
  shift(x: number, z: number, by: number): void {
    const c = Math.cos(by), s = Math.sin(by);
    for (const b of this.all) { const u = b.x + x, w = b.z + z, p = b.vx, q = b.vz; b.x = c * u + s * w; b.z = c * w - s * u; b.vx = c * p + s * q; b.vz = c * q - s * p; }
  }
  draw(q: Paint, vals: Record<string, Value>): void {
    const { gl, data } = this;
    if (!this.all.length) return;
    this.all.forEach((b, i) => {
      const u = b.t / b.life, a = b.bright * Math.min(1, b.t * (b.bit === 1 ? 2.5 : 5)) * (b.bit === 1 ? (1 - u) ** 1.5 : b.bit === 2 ? (1 - u) * (.75 + .25 * Math.sin(b.t * 9 + b.seed * 30)) : 1 - u ** 4);
      data.set([b.x, b.y, b.z, b.size * (b.bit === 1 ? .5 + 1.9 * Math.sqrt(u) : b.bit === 0 ? .8 + .4 * u : 1), a, b.bit, b.seed, 0, b.c[0], b.c[1], b.c[2], b.solid], i * STRIDE);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.all.length * STRIDE);
    use(gl, q, vals); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.all.length);
  }
  free(): void { this.gl.deleteBuffer(this.buffer); this.gl.deleteVertexArray(this.vao); this.all = []; }
}
