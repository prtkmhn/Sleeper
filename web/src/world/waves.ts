// Each wave closes on the unit square. The height derivative is analytic.
export const modes = [
  [2,1],[1,-3],[3,3],[4,-2],[5,1],[-3,5],[2,6],[7,-2],[6,5],[9,2],[-4,9],[8,-7]
];
export const WAVES = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vUv;
out vec4 o;
const vec2 modes[12]=vec2[12](${modes.map(([x,y])=>'vec2('+x+','+y+')').join(',')});
vec2 slope(vec2 uv,out vec3 h) {
  h=vec3(0.);
  vec2 s=vec2(0.);
  for(int i=0;i<12;i++){
    vec2 k=modes[i];
    float inv=1./length(k);
    float phase=6.2831853*dot(k,uv)+float(i)*4.37+uTime*(.125+inv*.65);
    vec2 dir=k*inv;
    float gain=.284+.058*sin(float(i)*2.);
    s+=gain*dir*inv*cos(phase)/6.2831853;
    h-=gain*sin(phase)*dir.xxy*dir.xyy;
  }
  return s;
}
void main(){
  vec3 h;
  vec2 surface=slope(vUv,h);
  vec2 q=vUv-.68*surface;
  vec2 shift=slope(q,h);
  q=mix(q,vUv-shift,.59);
  shift=slope(q,h);
  float area=abs((1.+h.x)*(1.+h.z)-h.y*h.y);
  float light=inversesqrt(.024+area*area);
  o=vec4(light/6.5,.5+surface*3.,1.);
}`;

export const PROJECT = `
uniform highp sampler2D uWaves;
float focusedLight(vec2 uv,float lod) {
  float average=textureLod(uWaves,vec2(.5),10.).r;
  vec2 q=mat2(.72,.49,-.49,.72)*uv+uCalm.y*vec2(-.008,.005);
  float a=textureLod(uWaves,uv,lod).r;
  // A quiet sea keeps its net of light, only softer.
  float soft=1.-.42*uCalm.x;
  if(uQuality>1.5) return mix(1.,a/max(.01,average),soft);
  float b=textureLod(uWaves,q,lod+.48).r;
  return mix(1.,(.77*a+.23*b)/max(.01,average),soft);
}
vec3 net(vec3 wp,float blur) {
  vec2 uv=(wp.xz-wp.y*uSunDir.xz/uSunDir.y)/8.;
  float dist=distance(uCam,wp);
  float lod=max(0.,log2(max(.01,dist)*.036))+blur;
  float c=focusedLight(uv,lod);
  vec3 light=vec3(c);
  if(dist<13. && uQuality<.5) {
    vec2 e=vec2(.001,0.)*(1.-smoothstep(10.,24.,dist));
    light.rb=vec2(focusedLight(uv+e,lod),focusedLight(uv-e,lod));
  }
  return light;
}
`;
