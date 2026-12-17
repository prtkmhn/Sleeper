// Generative visual: domain-warped noise in the mode's palette, breathing with the sound.
import { useEffect, useRef } from 'react';
import type { EngineTelemetry } from '../dsp/engine';

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `
precision highp float;
uniform vec2 res;
uniform float t;
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2;
uniform float level; uniform float breath; uniform float wave; uniform float pulse;
uniform float bright; uniform float density; uniform float orb;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0., a = .5;
  mat2 r = mat2(.8,-.6,.6,.8);
  for(int i=0;i<5;i++){ v += a*noise(p); p = r*p*2.02 + 3.1; a *= .5; }
  return v;
}
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*res) / min(res.x,res.y);
  float tt = t*.035;
  vec2 q = vec2(fbm(uv*1.4 + tt), fbm(uv*1.4 - tt + 5.2));
  vec2 r = vec2(fbm(uv*1.6 + 2.*q + vec2(1.7,9.2) + tt*1.3), fbm(uv*1.6 + 2.*q + vec2(8.3,2.8) - tt));
  float f = fbm(uv*1.2 + 2.2*r + wave*.25);

  vec3 col = mix(c0, c1, smoothstep(.2, .85, f));
  col = mix(col, c2, smoothstep(.55, 1., f*f*(1.1+density*.6)) * (.45 + bright*.45));

  // Breathing orb
  float rad = .26 + .05*breath + .06*level + .02*pulse;
  float d = length(uv + .04*vec2(sin(tt*3.), cos(tt*2.3)));
  float glow = exp(-pow(d/rad, 2.2));
  col = mix(col, c2, glow*.55*orb);
  col += c2 * exp(-pow(d/(rad*.45), 2.)) * .18 * orb * (.6+level);

  // vignette + grain
  col *= 1. - .55*smoothstep(.35, 1.25, length(uv));
  col += (hash(gl_FragCoord.xy + fract(t)*100.) - .5) * .035;
  gl_FragColor = vec4(col, 1.);
}`;

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface Props {
  palette: string[];
  telemetry: () => EngineTelemetry;
  bright: number;
  density: number;
  orb?: number;
  className?: string;
}

export function Visual({ palette, telemetry, bright, density, orb = 1, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ palette, bright, density, orb, telemetry });
  live.current = { palette, bright, density, orb, telemetry };

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
    let raf = 0;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr * 0.6));
      canvas.height = Math.max(1, Math.round(h * dpr * 0.6));
    };
    resize();
    window.addEventListener('resize', resize);

    // Smoothed colours so mode changes melt into each other.
    const cur = live.current.palette.map(hexToRgb);
    let lastBeats = 0; let pulse = 0; let lvl = 0;
    const start = performance.now();

    if (!gl) {
      // Canvas 2D fallback.
      const g = canvas.getContext('2d')!;
      const frame = () => {
        const tgt = live.current.palette.map(hexToRgb);
        for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) cur[i][k] += (tgt[i][k] - cur[i][k]) * 0.03;
        const tel = live.current.telemetry();
        const css = (c: number[], a = 1) => `rgba(${c.map((x) => Math.round(x * 255)).join(',')},${a})`;
        const W = canvas.width, H = canvas.height;
        g.fillStyle = css(cur[0]); g.fillRect(0, 0, W, H);
        const r = Math.min(W, H) * (0.35 + 0.06 * tel.breath + 0.08 * tel.level);
        const grad = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r * 1.6);
        grad.addColorStop(0, css(cur[2], 0.8)); grad.addColorStop(0.45, css(cur[1], 0.5)); grad.addColorStop(1, css(cur[0], 0));
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        raf = requestAnimationFrame(frame);
      };
      frame();
      return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
    }

    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = { res: u('res'), t: u('t'), c0: u('c0'), c1: u('c1'), c2: u('c2'), level: u('level'), breath: u('breath'), wave: u('wave'), pulse: u('pulse'), bright: u('bright'), density: u('density'), orb: u('orb') };

    const frame = () => {
      const L = live.current;
      const tgt = L.palette.map(hexToRgb);
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) cur[i][k] += (tgt[i][k] - cur[i][k]) * 0.025;
      const tel = L.telemetry();
      if (tel.beats !== lastBeats) { pulse = 1; lastBeats = tel.beats; }
      pulse *= 0.9;
      lvl += (Math.min(1, tel.level * 4) - lvl) * 0.08;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.t, reduced ? 0 : (performance.now() - start) / 1000);
      gl.uniform3fv(U.c0, cur[0]); gl.uniform3fv(U.c1, cur[1]); gl.uniform3fv(U.c2, cur[2]);
      gl.uniform1f(U.level, lvl); gl.uniform1f(U.breath, tel.breath); gl.uniform1f(U.wave, tel.wave);
      gl.uniform1f(U.pulse, pulse); gl.uniform1f(U.bright, L.bright); gl.uniform1f(U.density, L.density); gl.uniform1f(U.orb, L.orb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    frame();
    const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(frame); };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
