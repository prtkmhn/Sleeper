// Shared by the shoreline pass and the lens, so refracted geometry
// meets the same moving waterline, including at low render resolution.
export const SWELL = /* glsl */ `
uniform float uSplit;
uniform float uSea;
uniform vec2 uStorm; // how far the storm has come, and its lightning
float waterline(float x, float t) {
  if (uSea == 3.) t *= .52;
  float amp = uSea == 3. ? 1.63 : uSea == 4. ? .42 : 1.;
  // Long rounded swells. Short waves this tall made the line look drawn with a ruler.
  return uSplit + amp*(.0165*sin(4.7*x+t*.86) + .0076*sin(10.3*x-t*1.21)
       + .0021*sin(21.*x+t*1.7) + .0005*sin(47.*x-t*1.9));
}
`;

export const COAST = /* glsl */ `
${SWELL}
float bird(vec2 q,float phase) {
  float a = abs(q.x);
  float wing = .32*sin(a*3.) + .46*a*sin(phase);
  return (1.-smoothstep(.036,.12,abs(q.y-wing)))*(1.-smoothstep(.67,1.,a));
}
// Fair-weather clouds in three rows, small ones far off and big ones overhead. Each has a flat foot and a
// domed top made of puffs: folding the noise leaves round lumps with creases between them.
// Returns how thick the cloud is at p, and how high up in it we are.
vec2 puff(vec2 p,float more,float t) {
  float best = -9., high = 0.; vec2 at = vec2(0.);
  for (int i=0;i<3;i++) {
    float row = float(i), wide = .17+.115*row;
    float cell = p.x/wide+t*(.011-.002*row)+row*4.37+.3, id = floor(cell);
    float a = hash1(vec3(id,row,3.)), b = hash1(vec3(id,row,8.));
    vec2 q = vec2((fract(cell)-.5)*wide,p.y-.038-.07*row-.028*row*b);
    float half_ = wide*(.27+.2*a+.1*more), tall = wide*(.13+.2*b*a+.12*more);
    float u = (q.x+wide*.05*(b-.5))/half_, v = q.y/tall;
    float dome = 1.-u*u-(v > 0. ? v*v : 34.*v*v)-step(a,.2-more);
    if (dome > best) { best = dome; high = v; at = q/wide+id*vec2(3.7,5.1)+row*9.; }
  }
  if (best < -.35) return vec2(-1.,0.);
  // Each layer of lumps is turned against the last, so no grid shows through.
  const mat2 turn = mat2(.79,.61,-.61,.79);
  vec2 s = turn*at*6.5;
  float n = .44*vnoise(vec3(s,t*.013));
  s = turn*s*1.63+n; n += .28*abs(2.*vnoise(vec3(s,t*.017))-1.);
  s = turn*s*2.2+n;  n += .17*abs(2.*vnoise(vec3(s,t*.024))-1.);
  s = turn*s*2.2;    n += .10*abs(2.*vnoise(vec3(s,t*.035))-1.);
  return vec2(best*.62+n*1.15-.62,high);
}
vec3 clouds(vec3 sky,vec2 p,vec2 sun,float more,vec3 bright,vec3 shade,float t) {
  vec2 c = puff(p,more,t);
  if (c.x < 0.) return sky;
  // A puff is bright where it faces the sun, and the flat foot lies in shade.
  vec2 way = normalize(sun-p+vec2(0.,.1));
  float lean = c.x-puff(p+way*.007,more,t).x;
  float lit = clamp(.26+.62*clamp(c.y,0.,1.)+lean*2.6,0.,1.);
  vec3 face = mix(shade,bright,lit);
  // Thin rims near the sun let it straight through.
  face += bright*.6*exp(-c.x*16.)*exp(-length(sun-p)*8.);
  return mix(sky,face,smoothstep(0.,.17,c.x)*.96);
}
float ridgeline(float x) { return .22*max(0.,.72-x)+.018*sin(23.*x)+.036*sin(9.*x); }
// A wooded shore: three ridges covered in rows of conifers, paler with distance, with mist at their feet.
vec3 headland(vec3 sky,vec2 q,float aspect) {
  float px = fwidth(q.y);
  for (int j=0;j<3;j++) {
    float near = float(j)*.5, layer = float(j);
    float x = q.x+.18*layer, tall = mix(.021,.046,near);
    float ground = ridgeline(x);
    if (q.y > ground+tall*1.6) continue;
    vec3 tone = mix(vec3(.17,.34,.42),vec3(.016,.085,.05),near*(1.6-.6*near));
    vec3 warm = mix(vec3(.10,.10,.07),vec3(.17,.17,.035),near);
    vec3 col = mix(sky,tone*.5,clamp((ground-q.y)/px+.5,0.,1.));
    float gap = tall*.4, wide = tall*.44;
    float first = ceil((ground-q.y)/gap)-1.;
    for (int k=0;k<4;k++) {
      float row = first+float(k);
      if (row < 0.) continue;
      float cell = x*aspect/wide+row*.37+layer*5.;
      float id = floor(cell);
      float seed = hash1(vec3(id,row,layer+41.));
      float foot = ridgeline((id+.5-row*.37-layer*5.)*wide/aspect)-row*gap;
      float y = (q.y-foot)/(tall*(.66+.72*seed));
      if (y < 0. || y > 1.) continue;
      float lean = hash1(vec3(id,row,layer+7.));
      float side = fract(cell)-.5+.3*(lean-.5);
      // Boughs hang in tiers, each one wider than the one above it.
      // The two sides grow their own boughs, and needles fray the edge.
      float tier = fract((1.-y)*(5.+3.*lean)+.8*abs(side)+(side > 0. ? .45 : 0.)+seed);
      float fray = sin(y*83.+side*61.+seed*40.)*sin(y*47.-side*97.);
      float width = (1.-y)*(.27+.31*tier+.055*fray)*(.85+.4*seed);
      float leaf = clamp((width-abs(side))*wide/px+.5,0.,1.);
      // Each bough shades the one below it and catches the light on its outer half.
      float round_ = side/max(.05,width);
      vec3 tree = tone*(.62+.7*seed)*(.45+.6*y)*(.42+.95*tier+.16*fray)
                + warm*smoothstep(-.5,.9,round_)*tier*(.35+.75*y)*(.5+seed)*1.5;
      col = mix(col,tree,leaf);
    }
    float mist = exp(-max(0.,q.y)*mix(17.,46.,near))*mix(.62,.34,near);
    sky = mix(col,vec3(.52,.76,.92),mist*clamp((ground+tall*.5-q.y)/tall,0.,1.));
  }
  return sky;
}
// Wind waves on the open sea at p: slope x and y, height, and the slope variance a pixel is too coarse to show.
// A pixel averages the waves inside it, so each train fades by the Gaussian it is seen through and turns into
// roughness instead. That is what makes distant water a sheen and not noise (Bruneton, Neyret, Holzschuch 2010).
vec4 windSea(vec2 p,float t,float gale,vec2 foot,int trains) {
  vec4 sea = vec4(0.);
  float k = .52;
  for (int i=0;i<trains;i++) {
    float turn = .3+1.15*sin(float(i)*2.4);
    vec2 way = vec2(sin(turn),cos(turn));
    float blur = k*length(way*foot);
    float seen = exp(-.5*blur*blur);
    float steep = gale*(i<2 ? .11 : .15);
    float phase = k*dot(way,p)+t*sqrt(9.8*k)*.5+float(i)*1.7;
    float crest = exp(sin(phase)-1.);
    float slope = steep*cos(phase)*crest*1.6;
    sea.xy += way*slope*seen;
    sea.z += (crest-.46)*steep/k*seen;
    sea.w += steep*steep*.34*(1.-seen);
    // Small waves crowd onto the crests of the big ones.
    p -= way*slope*.5/k;
    k *= 1.57;
  }
  return sea;
}
struct Air { vec3 low; vec3 high; vec3 light; vec2 sun; vec3 moon; float shore; };
// How much of the light at x lands in the pixel: a path that is narrow at the horizon and spreads toward us.
float path(float x,float from,float aspect,float drop) {
  float off = (x-from)*aspect/(.045+1.5*drop);
  return .06+.94*exp(-off*off);
}
// The sea from just above it, out to the horizon. "drop" is how far below the horizon we look.
vec3 seaView(float x,float drop,float aspect,float px,float t,float gale,Air air) {
  const float EYE = .42;
  drop = max(drop,.0006);
  float side = (x-.5)*aspect, z = EYE/drop;
  // Near swells stand up and hide the water behind them.
  for (int i=0;i<2;i++) {
    vec2 foot = vec2(z,z*z/EYE)*px;
    z = mix(z,(EYE-windSea(vec2(side*z,z),t,gale,foot,4).z)/drop,.6);
  }
  vec2 foot = vec2(z,z*z/EYE)*px;
  vec4 sea = windSea(vec2(side*z,z),t,gale,foot,9);
  // Close by we also see the small ripples that ride on the waves.
  vec2 fine = vec2(side*z,z)*3.4+vec2(t*.35,-t*.5);
  float close = exp(-foot.y*9.);
  sea.xy += close*gale*.3*(vec2(vnoise(vec3(fine,t*.7)),vnoise(vec3(fine+17.,t*.7)))-.5);
  sea.xy += close*close*gale*.24*(vec2(vnoise(vec3(fine*2.7,t)),vnoise(vec3(fine*2.7+9.,t)))-.5);
  vec3 v = normalize(vec3(side,-drop,1.));
  vec3 n = normalize(vec3(-sea.x,1.,-sea.y));
  float rough = sqrt(sea.w), facing = max(dot(n,-v),.015);
  float mirror = .02+.98*pow(1.-facing,5.*exp(-2.69*rough))/(1.+22.7*pow(rough,1.5));
  vec3 r = reflect(v,n);
  // Rough water shows us the faces that lean our way, and those mirror the sky higher up.
  r.y = abs(r.y)+rough*1.1;
  r = normalize(r);
  vec3 sky = mix(air.low,air.high,smoothstep(.02,.62,r.y));
  sky += air.low*.35*smoothstep(.5,.8,vnoise(vec3(r.xz/(r.y+.25)*1.7,t*.02)));
  sky = mix(sky,vec3(.022,.085,.062),air.shore*(1.-smoothstep(.16,.34,r.y+.05*sin(side*z*.7))));
  float lit = dot(air.low,vec3(.3,.5,.2));
  vec3 body = uStagePalette[0]*.55*min(1.,lit*1.4)
            + uStagePalette[1]*(.12+.5*smoothstep(-.04,.17,sea.z))*min(1.,lit);
  vec3 col = mix(body,sky,mirror);
  // Sun on the wavelets: sparks where we can see each one, a wide soft path where we cannot.
  float gloss = 1./(.0016+sea.w*.9);
  float spark = pow(max(0.,dot(r,normalize(vec3((air.sun.x-.5)*aspect,max(.012,air.sun.y),1.)))),gloss);
  // Close by, the path breaks into glints that open and shut.
  float glint = mix(1.,2.2*smoothstep(.42,.8,vnoise(vec3(side*z*5.,z*2.4,t*1.3))),exp(-foot.y*1.5));
  col += air.light*spark*min(6.,.013*gloss)*path(x,air.sun.x,aspect,drop)*glint;
  spark = pow(max(0.,dot(r,normalize(vec3(-.39*aspect,.3,1.)))),gloss*.5);
  col += air.moon*spark*min(3.,.007*gloss)*path(x,.11,aspect,drop)*glint;
  float cap = smoothstep(.09,.2,sea.z)*smoothstep(.48,.72,vnoise(vec3(side*z*2.1,z*1.3,t*.5)));
  col += air.low*cap*.5*gale*exp(-foot.y*3.);
  return mix(col,air.low,.42*exp(-drop*95.));
}
// Water climbing the glass at the waterline: a soft dark fold of water, and light that catches it only here and there.
vec3 lip(vec3 c,float x,float h,vec3 light,float t) {
  float catches = smoothstep(.42,.86,vnoise(vec3(x*7.,2.,t*.42))*.7+vnoise(vec3(x*23.,6.,t*.7))*.3);
  float shade = (h-.0075)/.0078, line = (h-.0016)/mix(.0008,.0021,catches);
  c *= 1.-.46*exp(-shade*shade);
  c += light*exp(-line*line)*(.05+.95*catches);
  // A little foam rides where the light catches.
  float froth = .6*vnoise(vec3(x*37.+h*90.,h*150.,t*.5))+.4*vnoise(vec3(x*83.-h*210.,h*320.+4.,t*.8));
  float foam = smoothstep(.5,.78,froth)*exp(-abs(h-.004)*260.);
  return c+light*foam*.42*catches;
}
// The underside of the wave against the glass: daylight coming through its thin edge, broken by ripples.
const float UNDER = .05;
vec4 under(float x,float h,float aspect,vec3 light,float t) {
  float deep = clamp(-h/UNDER,0.,1.);
  vec2 q = vec2((x-.5)*aspect,.9)/(.42+deep);
  q.y += .35*vnoise(vec3(q*vec2(4.,1.3)+7.,t*.3));
  float facet = .62*vnoise(vec3(q*vec2(7.,3.1),t*.5))+.38*vnoise(vec3(q*vec2(15.,6.3)+3.,t*.8));
  float bright = smoothstep(.44,.72,facet);
  vec3 c = light*mix(vec3(.02,.25,.36),vec3(.5,.95,1.),bright);
  return vec4(c,(1.-deep)*(1.-deep)*(.2+.62*bright));
}
// A city on the far shore: three rows of towers, hazy by day, with lit windows as the light goes.
// p is in viewport heights from the middle of the city, at the horizon.
vec3 city(vec3 sky,vec2 p,float px,vec3 haze,vec3 sunlight,float dark,float t) {
  if (abs(p.x) > .27 || p.y < 0. || p.y > .1) return sky;
  // The glow is gone before the box ends, so no edge shows in the sky.
  sky += vec3(1.,.58,.28)*dark*.3*exp(-p.y*26.)*exp(-p.x*p.x*34.)*smoothstep(.27,.14,abs(p.x))*smoothstep(.1,.045,p.y);
  for (int j=0;j<3;j++) {
    float row = float(j), wide = mix(.0125,.0185,row*.5);
    float cell = p.x/wide+row*3.7+31., id = floor(cell);
    float seed = hash1(vec3(id,row,5.)), kind = hash1(vec3(id,row,9.));
    float mid = (id+.5-row*3.7-31.)*wide;
    float crowd = exp(-mid*mid*46.);
    float tall = (.005+(.012+.062*seed*seed)*crowd)*(1.-.27*row)*(1.-smoothstep(.2,.25,abs(mid)));
    float side = (fract(cell)-.5)*wide, half_ = wide*(.31+.17*kind), off = abs(side);
    // Some towers step in near the top, some carry a mast.
    float top = kind > .45 ? tall*(1.-.17*smoothstep(half_*.5-px,half_*.5+px,off)) : tall+side*.3*step(kind,.16);
    float solid = clamp((half_-off)/px+.5,0.,1.)*clamp((top-p.y)/px+.5,0.,1.);
    float mast = clamp((.0006-off)/px+.6,0.,1.)*step(.72,kind)*step(.35,seed)*clamp((tall*1.24-p.y)/px+.5,0.,1.);
    float near = .34+.26*row;
    vec3 wall = mix(haze,mix(vec3(.075,.16,.25),vec3(.018,.02,.05),dark),near);
    // The side that faces the sun is lighter, and haze gathers at the foot.
    wall += sunlight*.13*(1.-dark*.6)*smoothstep(-half_,half_,side)*near;
    wall = mix(wall,haze,.45*exp(-p.y*70.)*(1.-.7*dark));
    vec2 grid = vec2(side,p.y)/vec2(.0031,.0037);
    vec2 pane = abs(fract(grid)-.5);
    float shape = (1.-smoothstep(.2,.36,pane.x))*(1.-smoothstep(.2,.34,pane.y))*step(p.y,top-.003)*step(off,half_*.86);
    float on = hash1(vec3(floor(grid)+id*17.,row+2.));
    float lit = step(.52,on)*(.55+.45*sin(t*.11+on*90.));
    wall += mix(vec3(.16,.2,.22)*step(.6,on),mix(vec3(1.5,.86,.36),vec3(.9,1.05,1.2),step(.9,on))*lit,dark)*shape*(.5+.5*near);
    sky = mix(sky,wall,max(solid,mast));
    // Aircraft lights on the masts.
    sky += vec3(1.6,.12,.08)*dark*mast*smoothstep(.0022,0.,abs(p.y-tall*1.22))*smoothstep(.3,.9,sin(t*1.3+seed*40.));
  }
  return sky;
}
// The air and sea share a fixed, distant horizon. The nearby swell moves
// independently. Screen y is measured in viewport heights, x in widths.
// Turning the view slides the far shore past, all the way round.
uniform vec2 uPan;
float around(float x) { return mod(x+uPan.x-.5+.5*uPan.y,uPan.y)-.5*uPan.y+.5; }
vec4 oceanView(vec2 uv, vec3 d, float h, float aspect, float px) {
  bool wake = uSea == 2., sunset = uSea == 3., shallow = uSea == 4.;
  float t = uTime;
  float day = wake ? sunriseProgress() : 1.;
  float warm = wake ? day : sunset ? 1. : 0.;
  float horizon = uSplit + (shallow ? .053 : .073);
  float y = uv.y-horizon;
  float x = around(uv.x);
  float sunX = wake ? .32 : sunset ? .63 : shallow ? .81 : .14;
  float sunY = wake ? mix(-.025,.097,day) : sunset ? .042 : .136;
  vec2 delta = vec2((x-sunX)*aspect,y-sunY);
  float radius = length(delta);
  vec3 low = mix(vec3(.22,.69,1.26),vec3(1.5,.39,.14),warm);
  vec3 high = mix(vec3(.018,.24,.93),vec3(.082,.035,.22),warm);
  vec3 sky = mix(low, high, smoothstep(-.035,.245,y));
  if (wake) sky = mix(vec3(.035,.022,.127),sky,day);
  vec3 clear = sky;
  if (y > 0.) sky = clouds(sky,vec2(x*aspect,y),vec2(sunX*aspect,sunY),0.,
    mix(vec3(1.5,1.5,1.46),vec3(1.7,.62,.27),warm)*(.12+.88*day),
    mix(vec3(.34,.55,.88),vec3(.27,.085,.22),warm)*(.24+.76*day),t);
  // Rotate the Round 4 sky toward the luminous headland.
  float az = -1.87 + 1.8*aspect*(x-.5);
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
  float cityX = shallow ? .47 : wake || sunset ? .15 : .8;
  float dark = wake ? 1.-day : sunset ? .72 : 0.;
  vec2 town = vec2((x-cityX)*aspect,y);
  sky = city(sky,town,px,clear,sunlight*day,dark,t);
  // A distant rocking skiff, seen side-on here and from below in withSky.
  vec2 boat = vec2(x-.77-.08*sin(t*.15), y-.006-.0014*sin(t*1.5));
  float hull = (1.-smoothstep(.033,.038,abs(boat.x)-boat.y))*(1.-smoothstep(.002,.004,abs(boat.y)));
  float mast = (1.-smoothstep(.0007,.0024,abs(boat.x)))*step(0.,boat.y)*step(boat.y,.026);
  float sail = step(0.,boat.x)*step(.006,boat.y)*step(boat.y+.72*boat.x,.025);
  sky = mix(sky,vec3(.86,.74,.48)*(.17+.83*day),sail);
  sky = mix(sky,vec3(.017,.029,.067),max(hull,mast));
  Air air;
  air.low = wake ? mix(vec3(.035,.022,.127),low,day) : low;
  air.high = wake ? mix(vec3(.012,.016,.07),high,day) : high;
  air.light = sunlight*day*2.4;
  air.sun = vec2(sunX,sunY);
  air.moon = wake ? vec3(.62,.7,.95)*(1.-day) : vec3(0.);
  air.shore = 0.;
  float gale = sunset ? 1.25 : shallow ? .62 : wake ? .7 : .95;
  float roll = .0011*gale*(sin(x*aspect*31.+t*.8)+.6*sin(x*aspect*57.-t*1.1));
  vec3 lens = mix(vec3(.75,.95,1.),sunlight,.4*warm)*(.2+.8*day);
  if (h < 0.) return under(x,h,aspect,lens,t);
  float drop = max(0.,roll-y);
  vec3 water = seaView(x,drop,aspect,px,t*(sunset ? .7 : 1.),gale,air);
  // The city's lights stretch down the water in broken columns.
  float column = vnoise(vec3(town.x*120.,3.,1.))*smoothstep(.3,.62,vnoise(vec3(town.x*60.,40.*log(drop+.004),t*.9)));
  water += vec3(1.,.6,.27)*dark*column*exp(-town.x*town.x*46.)*exp(-drop*42.)*.8;
  vec3 c = mix(water,sky,clamp((y-roll)/px+.5,0.,1.));
  c = lip(c,x,h,lens,t);
  return vec4(c,1.);
}

vec4 shoreline(vec2 uv,vec3 d) {
  float t = uTime;
  float h = uv.y - waterline(uv.x,t);
  float px = fwidth(uv.y), aspect = px/max(1e-6,fwidth(uv.x));
  if (h < -UNDER) discard;
  if (uSea > 0.) return oceanView(uv,d,h,aspect,px);
  // The trees and clouds live beyond the swell. Only their reflection
  // should travel with the wave against the lens.
  vec3 lens = vec3(.8,1.,.95)*(1.-.45*uStorm.x);
  if (h < 0.) return under(around(uv.x),h,aspect,lens,t);
  vec2 q = vec2(around(uv.x),uv.y-uSplit);
  vec3 sky = mix(vec3(.65,1.,1.6),vec3(.016,.21,.78),smoothstep(.03,.27,q.y));
  // Rain clouds pile up on the right, and cover everything when the storm comes.
  float storm = smoothstep(.42,1.04,q.x)*smoothstep(.03,.15,q.y);
  sky = mix(sky,vec3(.2,.27,.36),.8*uStorm.x);
  float grey = max(.55*storm,.8*uStorm.x);
  if (q.y > .03) sky = clouds(sky,vec2(q.x*aspect,q.y-.03),vec2(.62*aspect,.42),.25*storm+.75*uStorm.x,
    mix(vec3(1.5,1.52,1.48),vec3(.42,.5,.62),grey)*(1.+2.4*uStorm.y),
    mix(vec3(.36,.54,.8),vec3(.09,.13,.2),grey)*(1.+2.4*uStorm.y),t);
  sky = headland(sky,vec2(q.x,q.y-.051),aspect);
  for(int i=0;i<5;i++){
    float k = float(i);
    vec2 center = vec2(fract(.21*k+t*.023)*1.4-.24,.111+.036*sin(k*7.+t*.44));
    float b = bird((q-center)*vec2(20.,39.)*(1.+k*.16),t*3.+k);
    sky = mix(sky,vec3(.024,.043,.062),b);
  }
  Air air = Air(vec3(.65,1.,1.6),vec3(.05,.3,.95),vec3(1.1,1.1,.95),vec2(.62,.2),vec3(0.),1.);
  vec3 c = mix(seaView(q.x,.051-q.y,aspect,px,t,.62,air),sky,clamp((q.y-.051)/px+.5,0.,1.));
  c *= mix(vec3(1.),vec3(.62,.68,.76),uStorm.x)*(1.+.8*uStorm.y);
  return vec4(lip(c,q.x,h,lens,t),1.);
}
`;
