import { FULLSCREEN_VS, freeTarget, program, target, type GL } from './gl';

// A repeating field rendered once for relief or updated for animated refraction.
export function tile(gl: GL, size: number, unit: number, fragment: string) {
  const t = target(gl,size,size,false,false);
  const p = program(gl,FULLSCREEN_VS,fragment,'ocean tile');
  const vao = gl.createVertexArray();
  gl.bindTexture(gl.TEXTURE_2D,t.tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return {
    paint(time: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);
      gl.viewport(0,0,size,size);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      p.use();
      if(p.u.uTime) gl.uniform1f(p.u.uTime,time);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,t.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
    },
    destroy() { freeTarget(gl,t); gl.deleteProgram(p.prog); gl.deleteVertexArray(vao); }
  };
}

export const RELIEF = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;

vec2 randomCell(vec2 q,float period) {
  vec3 h = fract(mod(q,period).xyx*vec3(.1371,.1677,.1131));
  h += dot(h,h.yzx+17.3);
  return fract((h.xy+h.yz)*h.zx);
}
float field(vec2 uv,float period) {
  vec2 q = uv*period, i = floor(q), t = smoothstep(0.,1.,fract(q));
  return mix(mix(randomCell(i,period).x,randomCell(i+vec2(1,0),period).x,t.x),
             mix(randomCell(i+vec2(0,1),period).x,randomCell(i+1.,period).x,t.x),t.y);
}
vec2 stone(vec2 uv) {
  vec2 p = uv+.058*vec2(field(uv,5.),field(uv+.31,7.));
  float h = field(p,9.);
  float ridge = abs(field(p,18.)-.5);
  float crack = smoothstep(.008,.048,abs(field(p,11.)+.14*field(uv,43.)-.53));
  vec2 q = p*54.;
  float pit = 1.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
    vec2 o = vec2(x,y);
    vec2 d = o+randomCell(floor(q)+o,54.)-fract(q);
    pit = min(pit,dot(d,d));
  }
  return vec2(.21+.43*h-.38*ridge+.13*crack+.15*smoothstep(.004,.068,pit)+.07*field(uv,120.),field(p,27.));
}
void main(){
  vec2 h = stone(vUv);
  vec2 d = vec2(1./1024.,0.);
  vec2 slope = vec2(stone(vUv+d).x-stone(vUv-d).x,stone(vUv+d.yx).x-stone(vUv-d.yx).x);
  frag = vec4(.5+2.8*slope,h);
}`;
