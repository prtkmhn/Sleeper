import { type GL, draw, freeMesh, mesh, program } from '../gl';
import { applyCommon, type Frame } from '../frame';
import { COMMON } from '../shaders/common';

export const POKED = `
// How strongly a tap on the glass reaches something drawn at this point.
float poked(vec4 at) {
  vec2 d = (at.xy/max(at.w,.1) - uPoke.xy)*vec2(uPoke.w,1.);
  float age = uTime-uPoke.z;
  return at.w<.5 || age<0. ? 0. : exp(-dot(d,d)*22.)*smoothstep(0.,.3,age)*exp(-age*.8);
}
// It slips away from the finger, across the glass.
vec2 slip(vec4 at, float k) {
  vec2 d = (at.xy/max(at.w,.1) - uPoke.xy)*vec2(uPoke.w,1.);
  return normalize(d+vec2(1e-3,2e-3))*vec2(1./uPoke.w,1.)*k*.13*at.w;
}`;

// Distant baitfish are scenery. Stream four shoals on staggered tracks
// beyond the ensemble, with a travelling bend along each spine.
const vertex = `#version 300 es
${COMMON}
${POKED}
layout(location=0) in vec3 body;
uniform mat4 uViewProj;
uniform float uBand;
uniform float uNight;
out vec3 tint;
out vec3 wp, normal;
void main() {
  float id = float(gl_InstanceID), school = mod(id,4.);
  vec3 seed = fract(sin((id+2.)*vec3(31.17,64.21,57.37))*3451.53);
  float dir = mod(school,2.)*2.-1.;
  float t = uTime * mix(1.,.36,uNight);
  float path = fract(.39 + school*.317 + t*(.041+.005*school));
  float x = dir*(path-.5)*94. + (seed.x-.5)*22.;
  float phase = x*.19 + dir*t*.63 + school*2.;
  float y = uBand - 3.5 + school*4.1 + sin(phase)*(1.56+.36*uBreath) + (seed.y-.5)*4.7 + uRise*1.8;
  float z = -6.-school*5. + 6.*sin(.6*phase+school) + seed.z*6.;
  if(uEngine>.5) z-=12.;
  vec3 local = body*(1.1+seed.y*.86);
  float swim = t*8.+seed.z*23. + body.x*4.;
  local.z += (.14+.066*uBeat)*sin(swim)*pow(.54-body.x,2.);
  local.y += local.x*.32*cos(phase)*dir;
  local.xz *= dir;
  vec3 p = vec3(x,y,z)+local;
  gl_Position = uViewProj*vec4(p,1.);
  float k = poked(gl_Position);
  gl_Position.xy += slip(gl_Position,k*(.7+.6*seed.z));
  float flash = pow(max(0.,cos(phase+seed.z*6.+t)),14.);
  vec3 back = mix(vec3(.018,.14,.24),vec3(.95,.49,.085),step(1.5,school));
  vec3 flank = mix(back,vec3(.82,.97,1.),1.-smoothstep(-.09,.05,body.y));
  wp=p;
  normal=vec3(.03,body.y*5.,body.z*12.+.01);
  if (uEngine>.5) {
    tint=flank*(1.+flash*.8+1.4*k);
    return;
  }
  tint = fogged((flank*(.62+.13*uBeat+.38*flash))*(.09+.88*uLight)
      + uNight*vec3(.09,.41,.65)*(.45+flash),p)*(1.+1.4*k);
}`;
const fragment = `#version 300 es
${COMMON}
in vec3 wp, normal;
in vec3 tint; out vec4 color;
void main(){
  color=vec4(uEngine>.5 ? fogged(tint*underwaterLight(wp,normalize(normal),1.),wp) : tint,1.);
}`;

/** Which of the four distant shoals swims under a point of the glass, or -1. It follows the tracks of the shader above. */
export function shoalUnder(f: Frame, band: number, night: boolean, nx: number, ny: number, width: number, height: number, reach = 14): number {
  const m = f.viewProj, t = f.time * (night ? .36 : 1);
  let best = reach, found = -1;
  for (let school = 0; school < 4; school++) {
    const dir = school % 2 * 2 - 1, path = (.39 + school * .317 + t * (.041 + .005 * school)) % 1;
    for (let along = -9; along <= 9; along += 1.5) {
      const x = dir * (path - .5) * 94 + along, phase = x * .19 + dir * t * .63 + school * 2;
      const y = band - 3.5 + school * 4.1 + Math.sin(phase) * (1.56 + .36 * f.breath) + (f.rise ?? 0) * 1.8;
      const z = -3 - school * 5 + 6 * Math.sin(.6 * phase + school) - (f.engine > .5 ? 12 : 0);
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w < .5) continue;
      const dx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w - nx) * width * .5, dy = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w - ny) * height * .5;
      const d = Math.hypot(dx, dy) - f.proj[5] * height * .5 * 2 / w;
      if (d < best) { best = d; found = school; }
    }
  }
  return found;
}

export function shoal(gl: GL) {
  const programFish = program(gl,vertex,fragment,'distant shoals');
  const positions: number[] = [], faces: number[] = [];
  for (const [x,w] of [[-.34,.024],[-.2,.082],[.1,.135],[.27,.096],[.46,.008]]) {
    for (let k=0;k<6;k++) {
      const a = k*Math.PI/3, i = positions.length/3, j = k===5 ? i-5 : i+1;
      positions.push(x,w*Math.cos(a),.51*w*Math.sin(a));
      if (i>=6) faces.push(i,j,i-6,j,j-6,i-6);
    }
  }
  positions.push(-.54,.16,0, -.46,0,0, -.54,-.16,0);
  faces.push(0,30,31,3,31,32);
  const fish = mesh(gl,[{loc:0,size:3,data:new Float32Array(positions)}],new Uint16Array(faces));
  return {
    render(f: Frame, band: number, night: boolean, count: number) {
      programFish.use();
      applyCommon(gl,programFish,f);
      gl.uniform1f(programFish.u.uBand,band);
      gl.uniform1f(programFish.u.uNight,Number(night));
      gl.disable(gl.CULL_FACE);
      draw(gl,fish,gl.TRIANGLES,count);
    },
    destroy() { freeMesh(gl,fish); gl.deleteProgram(programFish.prog); },
  };
}
