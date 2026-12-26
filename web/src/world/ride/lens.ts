// A camera lens for the ride. What you sit on is sharp, what sweeps past the glass is large and soft and lies over everything
// behind it, and the distance melts into small round lights. The picture is taken apart once into what is behind the sharp
// stretch and what is before it, both are blurred small, and one last pass lays them together.
import { bind, forget, type GL, type Paint, use } from './gl';

export interface LensLook {
  /** Metres in front of the camera that are sharpest: your animal. */
  focus: number;
  /** Metres around it that stay fully sharp. */
  sharp: number;
  /** 0..1.5: how soft things close to the glass get, and how soft the distance gets. */
  near: number;
  far: number;
  /** Light spilling from bright things. */
  glow: number;
  /** 0..1: the edges of the picture stream softly outward from `centre`, the middle stays sharp. */
  speed: number;
  /** On the glass, -1..1, y up. */
  centre: readonly [number, number];
  /** How much darker the corners are, and how bright all of it is, 1 as it is. */
  shade: number;
  dim: number;
}

/** The widest discs, as parts of the height of the picture. */
export const NEAR = .05, FAR = .0085;
/** How far the picture streams at its corners. */
const STREAM = .10;
/** By how well the device keeps up: samples per edge, whether light may be brighter than white, how much smaller the soft
 * pictures are, and how often each soft pass looks around itself. */
const TIERS = [
  { edge: 4, hdr: true, small: 2, taps: 16, fill: 8 },
  { edge: 4, hdr: false, small: 2, taps: 12, fill: 8 },
  { edge: 2, hdr: false, small: 3, taps: 8, fill: 5 },
  { edge: 2, hdr: false, small: 0, taps: 6, fill: 0 },
] as const;

/** The sharp stretch: where it begins and where it ends, in metres. */
export const zone = (focus: number, sharp: number): [number, number] => [Math.max(.3, focus - sharp), focus + sharp];
/** How far out of focus something is, 0..1 of the widest disc: before the sharp stretch, and behind it. The shaders do the same. */
export const nearness = (m: number, from: number) => Math.min(1, Math.max(0, (from / m - 1) / 1.4));
export const farness = (m: number, to: number) => Math.min(1, Math.max(0, 1 - to / m));

const VS = `out vec2 uv;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;gl_Position=vec4(q*2.-1.,0,1);}`;
const ZONE = `uniform vec2 zone;float metres(float d){return .2002/(2.002-2.*d);}
float nearC(float m){return clamp((zone.x/m-1.)/1.4,0.,1.);}float farC(float m){return clamp(1.-zone.y/m,0.,1.);}`;
/** wind: the middle it streams from (0..1 of the picture), how far, and the width over the height. */
const WIND = `uniform vec4 wind;vec2 stream(vec2 u){vec2 d=(u-wind.xy)*2.;float l=length(d*vec2(max(.75,wind.w),1.));return d*wind.z*smoothstep(.42,1.25,l)*.5;}
float spin=0.;vec2 disc(float i,float n){float a=i*2.399963+spin;return vec2(cos(a)/wind.w,sin(a))*sqrt((i+.5)/n);}`;

/* Behind: the colour of what is not before the sharp stretch. Its alpha says what the pixel is: under .25 something near
 * (0 the nearest), .25 sharp, from .27 to 1 how far out of focus the distance is. Before: only near things, and how much of the pixel they cover. */
const SPLIT = `in vec2 uv;layout(location=0) out vec4 a;layout(location=1) out vec4 b;uniform sampler2D S,D;uniform vec2 px;${ZONE}
void main(){vec3 s=vec3(0);float ws=0.,fs=0.,big=0.;b=vec4(0);
 for(int i=0;i<4;i++){vec2 u=uv+(vec2(i&1,i>>1)-.5)*px;vec3 c=min(texture(S,u).rgb,vec3(4.));float m=metres(texture(D,u).r),n=nearC(m),f=farC(m),g=smoothstep(0.,.10,n);
  b+=vec4(c*g*(1.+3.*smoothstep(.76,1.05,dot(c,vec3(.30,.59,.11)))),g)*.25;float w=(1.-g)*(f>0.?1.:.02)+.0001;s+=c*w;fs+=f*w;ws+=w;big=max(big,n);}
 float f=fs/ws;a=vec4(s/ws,b.a>.5?.249*(1.-big):f<.004?.25:.27+.73*f);}`;
/** The distance, and what must be hidden behind the near things. Nothing sharp ever bleeds into it. */
const BACK = `in vec2 uv;out vec4 o;uniform sampler2D A;uniform float taps,one;uniform vec2 R;${WIND}
float hot(vec3 c){return 1.+5.*smoothstep(.72,1.05,dot(c,vec3(.30,.59,.11)));}
void main(){vec4 q=texture(A,uv);bool far=q.a>.26,near=q.a<.2495;float f=max(0.,(q.a-.27)/.73),n=near?1.-q.a*4.016:0.;vec2 v=stream(uv);float r=max(max(f*R.y,n*R.x*1.4),one*1.6),free=clamp(length(v)/one-.5,0.,1.);
 if(near)spin=1.5708*mod(floor(gl_FragCoord.x)+2.*mod(floor(gl_FragCoord.y),2.),4.)*.25+.7*mod(floor(gl_FragCoord.x),2.);
 float w=far?hot(q.rgb):.0005;vec3 s=q.rgb*w;
 for(float i=0.;i<taps;i++){vec2 d=disc(i,taps);vec4 e=texture(A,uv+d*r+v*(fract(i*.618034+.5)-.5));float at=sqrt((i+.5)/taps)*r,k=e.a>.26?1.:near&&e.a>.2495?.7:0.;
  if(far){float g=(e.a-.27)/.73;k*=max(free*clamp(g/(f+.01)*2.-.5,0.,1.),clamp(g*R.y/one-at/one+1.,0.,1.));}k*=hot(e.rgb);s+=e.rgb*k;w+=k;}
 o=vec4(s/w,1);}`;
/** How large the discs are here: first the nearest thing in each tile, then whatever reaches over from the neighbours. */
const TILE = `in vec2 uv;out vec4 o;uniform sampler2D A;uniform vec2 px;void main(){float n=0.;for(int i=0;i<16;i++){float a=texture(A,uv+(vec2(i&3,i>>2)-1.5)*px).a;n=max(n,a<.2495?1.-a*4.016:0.);}o=vec4(n);}`;
const REACH = `in vec2 uv;out vec4 o;uniform sampler2D A;uniform float one;uniform vec2 R;${WIND}
void main(){float n=0.,x=length(stream(uv))*.5;for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){vec2 d=vec2(i,j)*(R.x+x)/3.;float c=texture(A,uv+d/vec2(wind.w,1.)).r;n=max(n,c*clamp((c*R.x+x-length(d))/one+1.,0.,1.));}o=vec4(n);}`;
/** Near things spread over what is behind them, see-through at their edges. */
const FRONT = `in vec2 uv;out vec4 o;uniform sampler2D B,E;uniform float taps,tall;uniform vec2 R;${WIND}
void main(){float n=texture(E,uv).r;if(n<.012){o=vec4(0);return;}float r=n*R.x,lod=max(0.,log2(max(1.,r*tall*1.77/sqrt(taps)))-.7);vec2 v=stream(uv);vec4 s=textureLod(B,uv,lod);
 for(float i=0.;i<taps;i++)s+=textureLod(B,uv+disc(i,taps)*r+v*(fract(i*.618034+.5)-.5),lod);o=s/(taps+1.);}`;
const FILL = `in vec2 uv;out vec4 o;uniform sampler2D B,E;uniform float taps,one;uniform vec2 R;${WIND}
void main(){float n=texture(E,uv).r;vec4 s=texture(B,uv);if(n<.012){o=s;return;}float r=max(one,n*R.x*.30);for(float i=0.;i<taps;i++)s+=texture(B,uv+disc(i+.5,taps)*r);s/=taps+1.;o=s/max(s.a,.84);}`;
const BRIGHT = `in vec2 uv;out vec4 o;uniform sampler2D S;uniform vec2 px;void main(){vec3 s=vec3(0);for(int i=0;i<16;i++){vec3 c=min(texture(S,uv+(vec2(i&3,i>>2)-1.5)*2.*px).rgb,vec3(3.));float l=dot(c,vec3(.34,.50,.16));s+=c*smoothstep(.70,1.12,l);}o=vec4(s/16.,1);}`;
const HALO = `in vec2 uv;out vec4 o;uniform sampler2D B;uniform vec4 wind;void main(){vec4 s=texture(B,uv)*1.5;float w=1.5;for(float i=0.;i<14.;i++){float a=i*2.399963,q=(i+.5)/14.,k=exp(-q*2.2);s+=textureLod(B,uv+vec2(cos(a)/wind.w,sin(a))*sqrt(q)*.075,1.6)*k;w+=k;}o=s/w;}`;
/** The film: bright light rolls off softly, the corners fall, and a grain too fine to see keeps the slow colours free of bands. */
const FILM = `uniform float shade,dim;vec3 film(vec3 c,vec2 u){const float k=.86;float m=max(c.r,max(c.g,c.b));if(m>k){vec3 e=k+(1.-k)*(1.-exp((k-max(c,vec3(k)))/(1.-k)*1.6));c=mix(c*(k+(1.-k)*(1.-exp((k-m)/(1.-k)*1.6)))/m,mix(c,e,step(k,c)),.75);}
 vec2 q=(u-.5)*vec2(1.75,1.55);c*=1.-shade*smoothstep(.18,1.45,dot(q,q));float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),h=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);return c*dim+(g+h-1.)/200.;}`;
/** A picture that is smaller than the glass is drawn up with round, smooth edges, never as little squares: a curve through four points each way, in five looks. */
const LARGER = `uniform float up;vec3 larger(sampler2D S,vec2 u){if(up<.5)return texture(S,u).rgb;vec2 n=vec2(textureSize(S,0)),p=u*n-.5,i=floor(p),f=p-i,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),m=b+c,x=(i-.5)/n,y=(i+.5+c/m)/n,z=(i+2.5)/n;
 vec4 s=vec4(texture(S,vec2(y.x,x.y)).rgb,1.)*m.x*a.y+vec4(texture(S,vec2(x.x,y.y)).rgb,1.)*a.x*m.y+vec4(texture(S,y).rgb,1.)*m.x*m.y+vec4(texture(S,vec2(z.x,y.y)).rgb,1.)*d.x*m.y+vec4(texture(S,vec2(y.x,z.y)).rgb,1.)*m.x*d.y;return max(s.rgb/s.a,vec3(0.));}`;
/** Along the edge of something sharp the picture stays as it was drawn: what is behind it there would come in as little steps. */
const RIM = `float rim(float d){vec2 t=1./vec2(textureSize(D,0));return min(d,min(min(texture(D,uv+t).r,texture(D,uv-t).r),min(texture(D,uv+vec2(t.x,-t.y)).r,texture(D,uv+vec2(-t.x,t.y)).r)));}`;
const FINISH = `in vec2 uv;out vec4 o;uniform sampler2D S,D,A,B,G;uniform vec2 R,aone;uniform float one,glow;${ZONE}${WIND}${FILM}${LARGER}${RIM}
void main(){vec3 c=larger(S,uv);float d=texture(D,uv).r,m=metres(d),n=nearC(m),f=farC(metres(rim(d)));
 float k=max(smoothstep(.6,2.2,f*R.y/one),max(smoothstep(.10,.30,n),clamp(length(stream(uv))/one*.4-.2,0.,1.)*smoothstep(0.,.07,f)));
 if(k>0.){vec3 e=texture(A,uv).rgb;if(n>.05){e*=.2;for(int i=0;i<4;i++)e+=.2*texture(A,uv+(vec2(i&1,i>>1)*2.-1.)*aone).rgb;}c=mix(c,e,k);}vec4 b=texture(B,uv);c=c*(1.-b.a)+b.rgb;vec3 g=texture(G,uv).rgb*glow;c+=g*(1.-.75*min(c,vec3(1.)));o=vec4(film(c,uv),1);}`;
/** For devices that struggle: a few looks around, straight from the picture. */
const PLAIN = `in vec2 uv;out vec4 o;uniform sampler2D S,D;uniform vec2 R;uniform float one;${ZONE}${WIND}${FILM}${LARGER}${RIM}
void main(){vec3 c=larger(S,uv);float d=texture(D,uv).r,m=metres(d),n=nearC(m),f=farC(metres(rim(d))),r=max(f*R.y*.8,n*R.x*.25);vec2 v=stream(uv)*max(smoothstep(0.,.07,f),smoothstep(.1,.3,n));
 if(max(r,length(v))>one){float w=1.;for(float i=0.;i<6.;i++){vec2 u=uv+disc(i,6.)*r+v*(fract(i*.618034+.5)-.5);float e=metres(texture(D,u).r),k=n>0.?1.:step(zone.y,e);c+=texture(S,u).rgb*k;w+=k;}c/=w;}
 o=vec4(film(c,uv),1);}`;

/** What stands behind an open page: the picture small and truly soft, one way and then the other, and laid back over the glass along a smooth curve. */
const MIST = `in vec2 uv;out vec4 o;uniform sampler2D S;uniform vec2 d;uniform float wide;void main(){vec3 c=texture(S,uv).rgb;float w=1.,k=-.5/(wide*wide);
 for(float i=1.;i<9.;i+=2.){float a=exp(i*i*k),b=exp((i+1.)*(i+1.)*k);vec2 t=d*(i+b/(a+b));c+=(texture(S,uv+t).rgb+texture(S,uv-t).rgb)*(a+b);w+=2.*(a+b);}o=vec4(c/w,1);}`;
const LAY = `in vec2 uv;out vec4 o;uniform sampler2D S;uniform float a;void main(){vec2 n=vec2(textureSize(S,0)),u=uv*n-.5,i=floor(u),f=u-i,e=1.-f,w0=e*e*e/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,g=w0+w1,h=1.-g,x=(i-.5+w1/g)/n,y=(i+1.5+w3/h)/n;
 vec3 c=(texture(S,x).rgb*g.x+texture(S,vec2(y.x,x.y)).rgb*h.x)*g.y+(texture(S,vec2(x.x,y.y)).rgb*g.x+texture(S,y).rgb*h.x)*h.y;
 float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),q=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);o=vec4(c+(r+q-1.)/200.,1.)*a;}`;

/** Compiled together with what every part of the world shares. */
export const LENS_SHADERS: Record<string, [string, string]> = {
  lensSplit: [VS, SPLIT], lensBack: [VS, BACK], lensTile: [VS, TILE], lensReach: [VS, REACH], lensFront: [VS, FRONT], lensFill: [VS, FILL],
  lensBright: [VS, BRIGHT], lensHalo: [VS, HALO], lensFinish: [VS, FINISH], lensPlain: [VS, PLAIN], lensMist: [VS, MIST], lensLay: [VS, LAY],
};

export interface Sheet { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number }

/** Pictures on one frame buffer: `n` of colour, and depth if asked. */
function sheet(gl: GL, w: number, h: number, hdr: boolean, n = 1, depth = false): Sheet | undefined {
  const fb = gl.createFramebuffer(), tex: WebGLTexture[] = [];
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  forget(gl); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let i = 0; i < n + (depth ? 1 : 0); i++) {
    const t = gl.createTexture()!, deep = i === n, look = deep ? gl.NEAREST : gl.LINEAR;
    gl.bindTexture(gl.TEXTURE_2D, t); tex.push(t);
    if (deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, look], [gl.TEXTURE_MIN_FILTER, look]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, deep ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  }
  if (n > 1) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const s = { fb: fb!, tex, w, h }, ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  if (!ok) drop(gl, s);
  return ok ? s : undefined;
}
function drop(gl: GL, s?: Sheet): void { if (s) { s.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(s.fb); } }
const ONE = [0x8CE0], BOTH = [0x8CE0, 0x8CE1];

export class Lens {
  private none: WebGLVertexArrayObject | null;
  private made = '';
  private w = 0; private h = 0; private tier = 0;
  /** Where the world is drawn, with its depth. Undefined where the device cannot: then the world goes straight to the screen. */
  private scene?: Sheet;
  private edges?: { fb: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer };
  private soft: Sheet[] = [];

  constructor(private gl: GL, private paint: Record<string, Paint>, private half: boolean, /** False where even smooth edges cost too much. */ private edged = true) { this.none = gl.createVertexArray(); }

  /** Smooth edges: every point looked at several times, and put together before the lens. */
  private smooth(count: number, hdr: boolean): void {
    const { gl, w, h } = this, colors = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES) as Int32Array | null, depths = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES) as Int32Array | null;
    const n = [2, 4].find((x) => x >= count && colors?.includes(x) && depths?.includes(x)) ?? [2].find((x) => colors?.includes(x) && depths?.includes(x));
    if (!n) return;
    const fb = gl.createFramebuffer()!, color = gl.createRenderbuffer()!, depth = gl.createRenderbuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (const [b, type, at] of [[color, hdr ? gl.RGBA16F : gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, type, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    this.edges = { fb, color, depth };
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.rough();
  }
  private rough(): void { const e = this.edges, { gl } = this; if (e) { gl.deleteRenderbuffer(e.color); gl.deleteRenderbuffer(e.depth); gl.deleteFramebuffer(e.fb); this.edges = undefined; } }

  private build(): void {
    const { gl, w, h } = this, t = TIERS[this.tier];
    this.clear();
    const hdr = this.half && t.hdr;
    this.scene = sheet(gl, w, h, hdr, 1, true) ?? (hdr ? sheet(gl, w, h, false, 1, true) : undefined);
    if (!this.scene) return;
    if (t.edge && this.edged) this.smooth(t.edge, hdr);
    if (!t.small) return;
    const a = Math.ceil(w / t.small), b = Math.ceil(h / t.small), all = [
      // Behind and before; the soft distance; the near things twice; the size of their discs twice; the glow twice.
      sheet(gl, a, b, hdr, 2), sheet(gl, a, b, hdr), sheet(gl, a / 2, b / 2, hdr), sheet(gl, a / 2, b / 2, hdr),
      sheet(gl, w / 16, h / 16, false), sheet(gl, w / 16, h / 16, false), sheet(gl, w / 8, h / 8, hdr), sheet(gl, w / 8, h / 8, hdr),
    ];
    if (all.some((s) => !s)) { all.forEach((s) => drop(gl, s)); this.soft = []; } else this.soft = all as Sheet[];
    // Only these two are looked at from further away.
    for (const s of this.soft.length ? [this.soft[0].tex[1], this.soft[6].tex[0]] : []) { bind(gl, 0, s); gl.activeTexture(gl.TEXTURE0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); }
  }

  /** Binds the scene picture (colour + depth, multisampled where possible), sets the viewport and clears depth. tier 0 best .. 3 least. */
  begin(w: number, h: number, tier: number): void {
    const { gl } = this;
    if (gl.isContextLost()) return;
    this.w = Math.max(1, Math.round(w)); this.h = Math.max(1, Math.round(h)); this.tier = Math.min(3, Math.max(0, Math.round(tier)));
    const key = `${this.w} ${this.h} ${this.tier}`;
    if (key !== this.made) { this.made = key; this.build(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.edges?.fb ?? this.scene?.fb ?? null); gl.viewport(0, 0, this.w, this.h);
    gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  /** Every pass fills its whole picture, so what lay there before is never read back. */
  private pass(name: string, to: Sheet | null, vals: Parameters<typeof use>[2]): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null); gl.viewport(0, 0, to?.w ?? gl.drawingBufferWidth, to?.h ?? gl.drawingBufferHeight);
    if (to) gl.invalidateFramebuffer(gl.FRAMEBUFFER, to.tex.length > 1 ? BOTH : ONE);
    use(gl, this.paint[name], vals); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Finishes the picture and draws it to the screen, however large that is, or into `to`. */
  end(look: LensLook, to: Sheet | null = null): void {
    const { gl, scene, edges, w, h } = this;
    if (gl.isContextLost()) return;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
    if (scene) {
      if (edges) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, edges.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fb);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      }
      gl.bindVertexArray(this.none);
      const { taps, fill } = TIERS[this.tier], [S, D] = scene.tex, one = 1 / h, z = zone(look.focus, look.sharp), R = [NEAR * look.near, FAR * look.far];
      const wind = [look.centre[0] * .5 + .5, look.centre[1] * .5 + .5, STREAM * look.speed, w / h], last = { zone: z, wind, R, one, shade: look.shade, dim: look.dim, up: (to?.h ?? gl.drawingBufferHeight) > h * 1.05 ? 1 : 0 };
      if (this.soft.length) {
        const [split, back, front, fillS, tile, reach, bright, halo] = this.soft, [A, B] = split.tex, shine = look.glow > 0;
        this.pass('lensSplit', split, { S, D, px: [1 / w, 1 / h], zone: z });
        bind(gl, 6, B); gl.activeTexture(gl.TEXTURE0 + 6); gl.generateMipmap(gl.TEXTURE_2D);
        this.pass('lensBack', back, { A, taps, one: 1 / split.h, R, wind });
        this.pass('lensTile', tile, { A, px: [4 / w, 4 / h] });
        this.pass('lensReach', reach, { A: tile.tex[0], one: 1 / tile.h, R, wind });
        this.pass('lensFront', front, { B, E: reach.tex[0], taps, tall: split.h, R, wind });
        this.pass('lensFill', fillS, { B: front.tex[0], E: reach.tex[0], taps: fill, one: 1 / front.h, R, wind });
        if (shine) {
          this.pass('lensBright', bright, { S, px: [1 / w, 1 / h] });
          bind(gl, 6, bright.tex[0]); gl.activeTexture(gl.TEXTURE0 + 6); gl.generateMipmap(gl.TEXTURE_2D);
          this.pass('lensHalo', halo, { B: bright.tex[0], wind });
        }
        this.pass('lensFinish', to, { S, D, A: back.tex[0], B: fillS.tex[0], G: halo.tex[0], aone: [1 / back.w, 1 / back.h], glow: look.glow, ...last });
      } else this.pass('lensPlain', to, { S, D, ...last });
      gl.bindVertexArray(null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null); gl.viewport(0, 0, to?.w ?? gl.drawingBufferWidth, to?.h ?? gl.drawingBufferHeight);
  }

  private clear(): void { this.rough(); drop(this.gl, this.scene); this.scene = undefined; this.soft.forEach((s) => drop(this.gl, s)); this.soft = []; }
  free(): void { this.clear(); this.made = ''; if (this.none) this.gl.deleteVertexArray(this.none); this.none = null; }
}

/** The picture behind an open page. While the page comes, the full picture is softened more and more; once it stands there only a small one
 *  is drawn (`room`) and softened, which looks the same and costs a sixteenth. */
export class Mist {
  private half?: Sheet; private quarter?: Sheet; private soft: Sheet[] = []; private made = '';
  constructor(private gl: GL, private paint: Record<string, Paint>, private none: WebGLVertexArrayObject) {}

  private ready(): boolean {
    const { gl } = this, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, key = `${w} ${h}`;
    if (key !== this.made) { this.free(); this.made = key; this.quarter = sheet(gl, w / 4, h / 4, false); this.soft = [0, 1].map(() => sheet(gl, w / 8, h / 8, false)).filter((s) => !!s) as Sheet[]; }
    return !!this.quarter && this.soft.length === 2;
  }
  /** Where the small picture is drawn, a quarter as wide and high. Undefined where the device cannot. */
  room(): Sheet | undefined { return this.ready() ? this.quarter : undefined; }

  /** Lays the soft picture over the glass. `soft`: 0..1. `small`: made from the small picture, else from what is on the glass now. */
  lay(soft: number, small: boolean): void {
    const { gl } = this, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!this.ready()) return;
    const [a, b] = this.soft, q = this.quarter!, shrink = (from: Sheet | null, to: Sheet) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from?.fb ?? null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb); gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, ONE);
      gl.blitFramebuffer(0, 0, from?.w ?? w, from?.h ?? h, 0, 0, to.w, to.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none);
    if (!small) { this.half ??= sheet(gl, w / 2, h / 2, false); if (!this.half) return; shrink(null, this.half); shrink(this.half, q); }
    else if (this.half) { drop(gl, this.half); this.half = undefined; }
    shrink(q, a);
    const wide = 1 + 1.7 * soft;
    for (const [from, to, d] of [[a, b, [1 / a.w, 0]], [b, a, [0, 1 / a.h]]] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h); gl.invalidateFramebuffer(gl.FRAMEBUFFER, ONE);
      use(gl, this.paint.lensMist, { S: from.tex[0], d, wide }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    const over = small ? 1 : Math.min(1, soft * 1.6);
    if (over < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    use(gl, this.paint.lensLay, { S: a.tex[0], a: over }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  free(): void { const { gl } = this; for (const s of [this.half, this.quarter, ...this.soft]) drop(gl, s); this.half = this.quarter = undefined; this.soft = []; this.made = ''; }
}
