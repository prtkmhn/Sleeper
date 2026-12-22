// Shared by the shoreline pass and the lens, so refracted geometry
// meets the same moving waterline, including at low render resolution.
export const SWELL = /* glsl */ `
uniform float uSplit;
uniform float uSea;
float waterline(float x, float t) {
  if (uSea == 3.) t *= .52;
  float amp = uSea == 3. ? 1.63 : uSea == 4. ? .42 : 1.;
  return uSplit + amp*(.016*sin(5.6*x+t*.94) + .009*sin(12.*x-t*1.34)
       + .003*sin(28.*x+t*2.1) + .0018*sin(64.*x-t*1.8));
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
    float twig = hash1(vec3(floor(cell),floor(y*60.),layer));
    float needle = (.36+.18*cos(y*31.)+.24*twig)*(1.-y);
    vec3 green = mix(vec3(.14,.29,.33),vec3(.011,.085,.047),layer*.46);
    if (y < 0. || (y<1. && abs(fract(cell)-.5)<needle))
      sky = green*(.74+.46*seed)+vec3(.21,.145,.023)*smoothstep(.07,1.,y)
            *(.35+twig)*smoothstep(.22,.65,fract(cell));
  }
  return sky;
}
// The air and sea share a fixed, distant horizon. The nearby swell moves
// independently. Screen y is measured in viewport heights, x in widths.
// Turning the view slides the far shore past, all the way round.
uniform vec2 uPan;
float around(float x) { return mod(x+uPan.x-.5+.5*uPan.y,uPan.y)-.5*uPan.y+.5; }
vec4 oceanView(vec2 uv, vec3 d, float h) {
  bool wake = uSea == 2., sunset = uSea == 3., shallow = uSea == 4.;
  float t = uTime;
  float day = wake ? sunriseProgress() : 1.;
  float warm = wake ? day : sunset ? 1. : 0.;
  float horizon = uSplit + (shallow ? .053 : .073);
  float y = uv.y-horizon;
  float x = around(uv.x);
  float sunX = wake ? .32 : sunset ? .63 : shallow ? .81 : .14;
  float sunY = wake ? mix(-.025,.097,day) : sunset ? .042 : .136;
  vec2 delta = vec2((x-sunX)*.46,y-sunY);
  float radius = length(delta);
  vec3 low = mix(vec3(.22,.69,1.26),vec3(1.5,.39,.14),warm);
  vec3 high = mix(vec3(.018,.24,.93),vec3(.082,.035,.22),warm);
  vec3 sky = mix(low, high, smoothstep(-.035,.245,y));
  if (wake) sky = mix(vec3(.035,.022,.127),sky,day);
  // Two cloud decks with wind-dependent distortion and a sun-facing lip.
  vec3 cloudPos = vec3(x*3.+t*.017, max(y,0.)*14.,2.5);
  float weather = fbm(cloudPos+vec3(.8*fbm(cloudPos*1.6),0.,0.));
  float coverage = smoothstep(.38,.63,weather)*smoothstep(.005,.085,y);
  vec3 cloud = mix(vec3(.87,1.04,1.24),vec3(.45,.095,.18),warm);
  cloud += vec3(1.,.5,.22)*warm*exp(-abs(weather-.48)*13.);
  sky = mix(sky,cloud*(.24+day*1.18),coverage);
  // Rotate the Round 4 sky toward the luminous headland.
  float az = -1.87 + .83*(x-.5);
  vec3 legacy = skyAbove(normalize(vec3(cos(az),max(y,0.)*2.45,sin(az))));
  float promontory = (.045+.016*sin(x*32.)+.008*sin(73.*x))*(1.-smoothstep(-.08,.31,x));
  float coast = (1.-smoothstep(promontory,promontory+.004,y))*(1.-smoothstep(.19,.31,x));
  if (y < promontory && !wake && !sunset) legacy *= vec3(.18,.48,.43);
  sky = mix(sky,legacy,max(coast,wake ? (1.-day)*smoothstep(.025,.062,y) : .018));
  vec3 sunlight = mix(vec3(1.,.91,.74),vec3(1.,.46,.125),warm);
  float corona = .31*exp(-radius*12.)+2.4*exp(-radius*62.);
  float spikes = pow(abs(cos(atan(delta.y,delta.x)*5.)),18.)*exp(-radius*32.);
  sky += sunlight * day*(corona + spikes + 7.*(1.-smoothstep(.008,.012,radius)));
  if (wake || shallow) {
    for(int i=0;i<4;i++) {
      float k = float(i);
      vec2 center = vec2(fract(k*.219+t*.026)*1.44-.23,.066+.04*sin(k*9.+t*.47));
      sky = mix(sky,vec3(.045,.026,.058),bird((vec2(x,y)-center)*vec2(19.,41.)*(1.+k*.27),t*2.7+k));
    }
  }
  // A distant rocking skiff, seen side-on here and from below in withSky.
  vec2 boat = vec2(x-.77-.08*sin(t*.15), y-.006-.0014*sin(t*1.5));
  float hull = (1.-smoothstep(.033,.038,abs(boat.x)-boat.y))*(1.-smoothstep(.002,.004,abs(boat.y)));
  float mast = (1.-smoothstep(.0007,.0024,abs(boat.x)))*step(0.,boat.y)*step(boat.y,.026);
  float sail = step(0.,boat.x)*step(.006,boat.y)*step(boat.y+.72*boat.x,.025);
  sky = mix(sky,vec3(.86,.74,.48)*(.17+.83*day),sail);
  sky = mix(sky,vec3(.017,.029,.067),max(hull,mast));
  float forward = 1./max(.024,.036-y);
  vec2 seaPos = vec2((x-.5)*forward,forward*1.83);
  vec3 wave = ceilingWave(seaPos,t*(sunset ? .51 : 1.),sunset ? 1. : .3);
  float chop = fbm(vec3(seaPos*vec2(1.9,4.8),t*.39));
  float tilt = wave.x+1.1*(chop-.49)+.08*sin(seaPos.y*11.+wave.x*9.);
  float fresnel = clamp(.44 + tilt + .1*wave.z,.02,.94);
  vec3 sea = mix(uStagePalette[0],mix(low,high,.35),fresnel*fresnel)*(.24+.76*day);
  float reflection = exp(-abs(x-sunX+tilt*.34)*14.);
  sea += sunlight*day*reflection*(.23+pow(fresnel,6.)*6.);
  float turbulence = vnoise(vec3(x*52.,h*213.,t*1.7));
  float edge = exp(-abs(h+.005*(turbulence-.5))*610.) * smoothstep(.22,.65,turbulence);
  edge += .28*exp(-abs(h-.007-.0018*wave.z)*840.)*chop;
  float white = smoothstep(.27,.48,tilt)*(.42+.58*chop);
  sea += vec3(.64,.91,1.)*(white+edge*(.19+1.65*chop))*(.28+.72*day);
  float horizonChop = (.003*wave.z + .006*(chop-.5))*(sunset ? 2.1 : 1.);
  return vec4(mix(sea,sky,smoothstep(-.003,.001,y+horizonChop)),smoothstep(-.026,-.001,h));
}

vec4 shoreline(vec2 uv,vec3 d) {
  float t = uTime;
  float h = uv.y - waterline(uv.x,t);
  if (h < -.026) discard;
  if (uSea > 0.) return oceanView(uv,d,h);
  // The trees and clouds live beyond the swell. Only their reflection
  // should travel with the wave against the lens.
  vec2 q = vec2(around(uv.x),uv.y-uSplit);
  vec3 sky = mix(vec3(.65,1.,1.6),vec3(.016,.21,.78),smoothstep(.03,.27,q.y));
  vec3 wind = vec3(q.x*3.+t*.017,q.y*10.,1.9);
  float cloud = fbm(wind+.39*fbm(wind*3.));
  float storm = smoothstep(.42,1.04,q.x)*smoothstep(.03,.15,q.y);
  vec3 face = mix(vec3(1.45,1.52,1.47),vec3(.065,.11,.21),storm);
  face += .33*exp(-abs(.49-cloud)*26.);
  sky = mix(sky,face*(.3+cloud),smoothstep(.44,.64,cloud+.19*storm));
  sky = headland(sky,vec2(q.x,q.y-.051));
  for(int i=0;i<5;i++){
    float k = float(i);
    vec2 center = vec2(fract(.21*k+t*.023)*1.4-.24,.111+.036*sin(k*7.+t*.44));
    float b = bird((q-center)*vec2(20.,39.)*(1.+k*.16),t*3.+k);
    sky = mix(sky,vec3(.024,.043,.062),b);
  }
  // Reflected ribbons between the distant horizon and the lens.
  float chop = fbm(vec3(q.x*21.,h*158.,t*.86));
  float glint = sin(490.*h + 11.*chop + 3.*sin(18.*q.x-t) + t*2.);
  float foam = exp(-abs(h+.008*(chop-.5))*520.);
  vec3 sea = mix(vec3(.008,.067,.079),sky,.22+.19*glint);
  sea += vec3(.44,.86,.91)*(.075+2.1*foam+.7*smoothstep(.59,.75,chop))*(.84+.35*glint);
  return vec4(mix(sea,sky,smoothstep(.045,.053,q.y+.009*(chop-.5))),smoothstep(-.026,-.002,h));
}
`;
