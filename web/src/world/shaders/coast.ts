// Shared by the shoreline pass and the lens, so refracted geometry
// meets the same moving waterline, including at low render resolution.
export const SWELL = /* glsl */ `
uniform float uSplit;
float waterline(float x, float t) {
  return uSplit + .016*sin(5.6*x+t*.94) + .009*sin(12.*x-t*1.34)
       + .003*sin(28.*x+t*2.1) + .0018*sin(64.*x-t*1.8);
}
`;

export const COAST = /* glsl */ `
${SWELL}
float bird(vec2 q,float phase) {
  float a = abs(q.x);
  float wing = .32*sin(a*3.) + .46*a*sin(phase);
  return (1.-smoothstep(.036,.12,abs(q.y-wing)))*(1.-smoothstep(.67,1.,a));
}
vec3 headland(vec3 sky,vec2 q) {
  for (int j=0;j<3;j++) {
    float layer = float(j);
    float x = q.x+.18*layer;
    float ground = .22*max(0.,.72-x)+.018*sin(23.*x)+.036*sin(9.*x);
    float cell = x*(63.-layer*19.);
    float seed = hash1(vec3(floor(cell),layer,41.));
    float crown = (.012+.038*seed)*(.6+layer*.42);
    float y = (q.y-ground)/crown;
    float needle = (.38+.15*cos(y*31.))*(1.-y);
    vec3 green = mix(vec3(.14,.29,.33),vec3(.011,.085,.047),layer*.46);
    if (y < 0. || (y<1. && abs(fract(cell)-.5)<needle))
      sky = green*(.78+.3*seed)+vec3(.16,.09,.012)*smoothstep(.3,1.,y);
  }
  return sky;
}
vec4 shoreline(vec2 uv,vec3 d) {
  float t = uTime;
  float h = uv.y - waterline(uv.x,t);
  if (h < -.026) discard;
  vec2 q = vec2(uv.x + .24*d.x,h);
  float elevation = max(h-.044,0.);
  vec3 air = normalize(vec3(d.x,elevation*1.73,d.z));
  vec3 sky = mix(vec3(.59,.84,1.),vec3(.016,.16,.53),smoothstep(.01,.32,h));
  float cloud = fbm(vec3(q.x*4.+t*.025,q.y*12.,1.9));
  sky = mix(sky,vec3(.63,.79,.94)*(.6+cloud),smoothstep(.46,.75,cloud));
  sky *= 1.-.67*smoothstep(.44,1.05,q.x)*smoothstep(.04,.16,h);
  sky = headland(sky,vec2(q.x,h-.029));
  for(int i=0;i<5;i++){
    float k = float(i);
    vec2 center = vec2(fract(.21*k+t*.023)*1.4-.24,.111+.036*sin(k*7.+t*.44));
    float b = bird((q-center)*vec2(20.,39.)*(1.+k*.16),t*3.+k);
    sky = mix(sky,vec3(.024,.043,.062),b);
  }
  // Reflected ribbons between the distant horizon and the lens.
  float glint = sin(490.*h + 3.*sin(18.*q.x-t) + t*2.);
  float foam = exp(-abs(h)*470.);
  vec3 sea = mix(vec3(.012,.12,.18),sky,.27+.23*glint);
  sea += vec3(.44,.86,.91)*(.19+1.9*foam)*(.84+.35*glint);
  return vec4(mix(sea,sky,smoothstep(.022,.041,h)),smoothstep(-.026,-.002,h));
}
`;
