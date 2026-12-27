// Words that break into light. What a finger writes lies on the water as one stroke of light, however fast it wrote: the points run together
// like drops. Let go, every stroke comes apart from its beginning to its end into a few sparks that drift up like plankton, and in two seconds it is gone.
import { forget, type GL, type Paint, type Target, target, use, type Value } from '../ride/gl';
import { COMMON, FULL } from '../ride/realm';
import { clamp } from '../ride/sky';

const NEVER = 1e6, MOST = 3000, STRIDE = 6;
/** Seconds: all of them start within so many, a stroke takes that long to come apart, and a spark lives so long at the most. */
export const START = .75, APART = .34, LIVES = 1.10;
/** So many sparks from everything together. More would be rain. */
const SPARKS = 150;
const HEAD = `layout(location=0) in vec4 A;layout(location=1) in vec2 B;uniform float asp,T;float h(float n){return fract(sin(n*91.7)*43758.5);}`;
/** Each point is a soft round drop, added up small: where they touch they are one. */
const INK_VS = `${HEAD}uniform float px;out float v;void main(){float in_=clamp((T-A.z)*4.5,0.,1.);in_=in_*in_*(3.-2.*in_);v=step(A.z,T)*in_*(1.-smoothstep(0.,${APART.toFixed(2)},T-A.w));gl_Position=v<.01?vec4(0.,0.,2.,1.):vec4(A.x/asp,A.y,0.,1.);gl_PointSize=max(1.5,B.x*px*(1.6-.6*in_));}`;
const INK = `in float v;out vec4 o;void main(){vec2 d=gl_PointCoord*2.-1.;float k=max(0.,1.-dot(d,d));o=vec4(k*k*v*.40);}`;
/** Light in the water in the shape of that: it lies on the waves and moves with them a little, brighter where they gather it, and lights the water around it. */
const LAY = `in vec2 uv,p;out vec4 o;uniform sampler2D I;uniform float asp,px;${COMMON}
void main(){vec2 e=1./vec2(textureSize(I,0)),w=(vec2(nz(p*.11+vec2(T*.013,0.)).r,nz(p*.11+vec2(.4,T*.011)).g)-.5)*6.*e;float k=texture(I,uv+w).r;float s=0.,n=0.;
 for(int i=0;i<10;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/10.);float g=1.-.6*r;s+=min(.5,texture(I,uv+w+vec2(cos(a),sin(a))*r*vec2(1./asp,1.)*.034).r)*g;n+=g;}s/=n;
 float body_=smoothstep(.17,.33,k),core=smoothstep(.26,.52,k),glint=.88+.30*smoothstep(.42,.66,nz(p*.23+vec2(T*.020,-T*.016)).b);
 vec3 warm=mix(vec3(1.,.90,.70),lit/max(.35,max(lit.r,max(lit.g,lit.b))),.35);float a=body_*.80;o=vec4(warm*(body_*.74+core*.26)*glint+warm*s*.34,a+s*.20*(1.-a));}`;
/** What is left of it: sparks, each its own way up. */
const SPARK_VS = `${HEAD}uniform float px,keep;out float v;out float w_;void main(){float i=float(gl_VertexID),r=h(i+.3),s=h(i+9.1),t=(T-A.w)/(${LIVES.toFixed(2)}*(.62+.38*r));v=0.;vec2 P=A.xy;w_=s;
 if(t>0.&&t<1.&&h(i+4.4)<keep){float u=T-A.w,e=1.-exp(-u*2.1);P+=vec2((h(i+2.)-.5)*.10*e+.030*sin(u*3.1+r*6.3)*e+.018*sin(u*5.3+s*9.),(.05+.17*s)*e+.055*u*u*(.5+r));v=smoothstep(0.,.10,t)*pow(1.-t,1.5)*(.72+.28*sin(T*(5.+4.*s)+r*20.));}
 gl_Position=v<.004?vec4(0.,0.,2.,1.):vec4(P.x/asp,P.y,0.,1.);gl_PointSize=px*(5.+9.*s*s)*(1.-.35*t);}`;
const SPARK = `in float v,w_;out vec4 o;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(mix(c,vec3(1.,.80,.50),.55*w_)*v*(exp(-d*d*7.)*1.15+.16*max(0.,1.-d)*max(0.,1.-d)),0);}`;
export const WORDS: Record<string, [string, string]> = { wordInk: [INK_VS, INK], wordLay: [FULL, LAY], wordSpark: [SPARK_VS, SPARK] };

/** How wide a drop has to be so that it runs together with the next one and no further, in half-heights of the glass. `per`: one point of the glass. */
export const wideOf = (nearest: number, per: number) => clamp(nearest * 1.08, 2.4 * per, 8.6 * per);

export class Words {
  private data = new Float32Array(MOST * STRIDE); private buffer: WebGLBuffer; private va: WebGLVertexArrayObject; private ink?: Target;
  private count = 0; private sent = 0; private groups: { id: number; u: number; v: number; n: number }[] = []; private leaving: { at: number; id: number; u: number; v: number }[] = []; private steps = Array.from({ length: 10 }, () => 9); private nth = 0; private told?: (group: number, u: number, v: number) => void; private gone = 0;
  constructor(private gl: GL) {
    this.buffer = gl.createBuffer()!; this.va = gl.createVertexArray()!; gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, n, from] of [[0, 4, 0], [1, 2, 16]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, from); } gl.bindVertexArray(null);
  }
  get any(): boolean { return this.count > 0; }
  /** One point of light at `u` and `v`, in half-widths of the glass. `per`: one point of the glass, in half-heights. */
  put(u: number, v: number, group: number, time: number, asp: number, per: number): void {
    if (this.count >= MOST) return;
    const x = u * asp, y = v * asp;
    const g = this.groups.find((q) => q.id === group) ?? (this.groups.push({ id: group, u: 0, v: 0, n: 0 }), this.groups[this.groups.length - 1]); g.u += u; g.v += v; g.n++;
    // How far it is from the one before says how close they lie: a pen sets them wide apart, a printed word close together. One leap to the next letter does not count.
    const { data } = this, n = this.count++, d = n ? Math.hypot(data[(n - 1) * STRIDE] - x, data[(n - 1) * STRIDE + 1] - y) : 99;
    if (d > .8 * per && d < 12 * per) { this.steps[this.nth = (this.nth + 1) % this.steps.length] = d; }
    const near = Math.min(...this.steps); data.set([x, y, time, NEVER + group, wideOf(near < 1 ? near : 8 * per, per), 0], n * STRIDE);
  }
  wipe(): void { this.count = this.sent = 0; this.groups = []; this.leaving = []; this.told = undefined; this.steps.fill(9); if (this.ink) { this.gl.deleteTexture(this.ink.tex); this.gl.deleteFramebuffer(this.ink.fb); this.ink = undefined; } }
  letGo(time: number, tell?: (group: number, u: number, v: number) => void): void {
    this.told = tell; const { data } = this, step = Math.min(.15, START / Math.max(1, this.groups.length)), from = time + .06; this.groups.sort((a, b) => a.id - b.id);
    this.leaving = this.groups.map((g, i) => ({ at: from + i * step, id: g.id, u: g.u / g.n, v: g.v / g.n }));
    // One group after the other, and in each of them one point after the other, as embers go.
    const when = new Map(this.leaving.map((l) => [l.id, l.at]));
    for (let i = 0; i < this.count; i++) { const w = data[i * STRIDE + 3]; if (w >= NEVER) data[i * STRIDE + 3] = (when.get(w - NEVER) ?? from) + step * ((i * .618) % 1); }
    this.sent = 0; this.gone = from + START + LIVES;
  }
  step(time: number): void {
    while (this.leaving.length && time >= this.leaving[0].at) { const l = this.leaving.shift()!; this.told?.(l.id, l.u, l.v); }
    if (this.told && !this.leaving.length && time > this.gone) { const t = this.told; this.wipe(); t(-1, 0, 0); }
  }
  /** Over the finished picture. `w`, `h`: its size; `css`: how many points high the glass is. */
  draw(paint: Record<string, Paint>, com: Record<string, Value>, none: WebGLVertexArrayObject, to: WebGLFramebuffer | null, w: number, h: number, css: number, half: boolean, T: number): void {
    const { gl, count } = this; if (!count) return;
    const asp = com.asp as number, iw = Math.min(w, Math.round(asp * 900)), ih = Math.round(iw / asp);
    gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    if (this.sent !== count) { gl.bufferSubData(gl.ARRAY_BUFFER, this.sent * STRIDE * 4, this.data, this.sent * STRIDE, (count - this.sent) * STRIDE); this.sent = count; }
    if (!this.ink || this.ink.w !== iw || this.ink.h !== ih) { if (this.ink) { gl.deleteTexture(this.ink.tex); gl.deleteFramebuffer(this.ink.fb); } gl.activeTexture(gl.TEXTURE0); this.ink = target(gl, iw, ih, half); forget(gl); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ink.fb); gl.viewport(0, 0, iw, ih); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    use(gl, paint.wordInk, { asp, px: ih, T }); gl.drawArrays(gl.POINTS, 0, count);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); gl.bindVertexArray(none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(gl, paint.wordLay, com, { I: this.ink.tex }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.va); use(gl, paint.wordSpark, { asp, T, px: h / css, keep: Math.min(1, SPARKS / count), c: [1, .93, .78] }); gl.drawArrays(gl.POINTS, 0, count);
  }
}
