import { FULLSCREEN_VS, type GL, freeTarget, program, target, type Target, units } from './gl';
import { applyCommon, type Frame } from './frame';
import { COMMON } from './shaders/common';

const MARCH = `#version 300 es
${COMMON}
uniform highp sampler2D uDepth;
uniform mat4 uInvViewProj;
in vec2 vUv;
out vec4 o;

float checker(vec2 a) { a=floor(a); return fract(a.x*.5+a.y*a.y*.75); }
float direct(sampler2DShadow tex,mat4 vp,vec3 p) {
  vec3 uv=(vp*vec4(p,1.)).xyz*.5+.5;
  float border=max(abs(uv.x-.5),abs(uv.y-.5));
  return mix(textureLod(tex,uv,0.),1.,smoothstep(.43,.5,border));
}
void main(){
  float z=texture(uDepth,vUv).r;
  vec4 h=uInvViewProj*vec4(vUv*2.-1.,z*2.-1.,1.);
  vec3 delta=h.xyz/h.w-uCam;
  vec3 d=normalize(delta);
  float reach=min(length(delta),55.);
  if(d.y>.001) reach=min(reach,max(4.,-uCam.y)/d.y);
  int count=uQuality<.5?26:uQuality<1.5?11:7;
  // An ordered 4x4 start offset: the blur below covers exactly 4x4, so its pattern cancels out.
  float jitter=checker(gl_FragCoord.xy*.5)*.25+checker(gl_FragCoord.xy)+.03;
  vec3 integral=vec3(0.);
  for(int i=0;i<30;i++) {
    if(i>=count) break;
    float t=(float(i)+jitter)/float(count);
    float r=t*t*reach;
    vec3 p=uCam+d*r;
    float lit=direct(uStaticDepth,uStaticVP,p)*direct(uMovingDepth,uMovingVP,p);
    vec2 q=p.xz-p.y*uSunDir.xz/uSunDir.y;
    float focus=smoothstep(1.07,1.86,focusedLight(q/19.,uQuality<.5?4.:3.));
    float gate=smoothstep(.92,1.45,focusedLight(q/31.,uQuality<.5?3.:2.));
    // Long openings parallel to the reef channel. Projecting the surface
    // coordinate at each sample keeps the light aligned with the sun.
    float crosswind=dot(q,vec2(.993,.12))+.42+.19*sin(.24*q.y+uTime*.23);
    float span=max(3.,length(q-uCam.xz));
    float band=(crosswind-.42)/span-.048-.019*sin(.14*uTime);
    float slit=exp(-band*band*1150.)+.42*exp(-4100.*pow(abs(band+.088),2.))
              +.32*exp(-2800.*pow(abs(band-.092),2.));
    float openWater=smoothstep(-.19,.38,d.y)*smoothstep(2.,7.,r);
    focus=focus*.49+gate*.16+slit*(.32+.68*gate+.65*focus)*openWater*2.9;
    integral+=lit*focus*downLight(p)*exp(-extinction*r)*(2.*t);
  }
  float phase=.24+.69/pow(max(.14,1.36-1.2*dot(d,uSunDir)),1.5);
  o=vec4(integral*vec3(.45,.93,1.)*seaTint*(phase*reach*.032/float(count)),min(1.,42./(420.-z*419.9)/60.));
}`;

const FILTER = `#version 300 es
precision highp float;
uniform highp sampler2D uInput;
in vec2 vUv;
out vec4 o;
void main(){
  vec2 pixel=1./vec2(textureSize(uInput,0));
  vec4 c=texture(uInput,vUv);
  vec3 sum=vec3(0.);
  float total=0.;
  // Four taps between texels average all sixteen neighbours.
  for(int y=0;y<2;y++) for(int x=0;x<2;x++){
    vec4 a=texture(uInput,vUv+(vec2(x,y)*2.-.5)*pixel);
    float w=1./(1.+5000.*pow(abs(a.a-c.a),2.));
    total+=w;
    sum+=a.rgb*w;
  }
  o=vec4(sum/total,c.a);
}`;

export class Shafts {
  private march;
  private blur;
  private raw?: Target;
  private smooth?: Target;
  private vao;
  constructor(private gl: GL) {
    this.march=program(gl,FULLSCREEN_VS,MARCH,'light integration');
    this.blur=program(gl,FULLSCREEN_VS,FILTER,'light denoise');
    this.vao=gl.createVertexArray();
  }
  render(f: Frame,scene: Target,hdr: boolean) {
    const gl=this.gl;
    // Extra phone pixels resolve silhouettes. Keep the diffuse shafts at the
    // safe tier's sampling density so their softness stays stable on promotion.
    const scale=f.level===0 ? 2 : f.level===1 ? Math.max(3, Math.max(f.width,f.height)/384) : 3;
    const w=Math.max(1,Math.floor(f.width/scale)),h=Math.max(1,Math.floor(f.height/scale));
    if(this.raw?.w!==w || this.raw.h!==h || !this.smooth) {
      this.free();
      this.raw=target(gl,w,h,hdr,false);
      this.smooth=target(gl,w,h,hdr,false);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.viewport(0,0,w,h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,scene.depthTex!);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.raw.fb);
    this.march.use();
    applyCommon(gl,this.march,f);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindTexture(gl.TEXTURE_2D,this.raw.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.smooth.fb);
    this.blur.use();
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0+units.uShafts);
    gl.bindTexture(gl.TEXTURE_2D,this.smooth.tex);
    gl.activeTexture(gl.TEXTURE0);
  }
  private free() {
    if(this.raw) freeTarget(this.gl,this.raw);
    if(this.smooth) freeTarget(this.gl,this.smooth);
  }
  destroy() {
    this.free();
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.march.prog);
    this.gl.deleteProgram(this.blur.prog);
  }
}
