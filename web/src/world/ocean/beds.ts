// What the ground is made of below the shelf and far out, and what shows far away in the deep. Only GLSL: water.ts lays it into its shaders.
import { realm as DEEP } from '../ride/realms/deep';
import { swap } from './swap';

/** The floors below: silt in the deep, the rock of the walls, frost under the ice, lava round the fire. `g` is the normal in the world, east, up and south. */
export const BEDS = swap(DEEP.floor!, ['vec3 floor_(', 'vec3 silty('], ['q.x*1.6+', 'q.x*1.602212+']) + `
// Small living lights that sit on the ground and on the walls. Each breathes in its own time, and wakes when the ring of a touch goes by. They never get smaller than you can see.
vec3 lights(vec2 u,float far,float wake){vec2 k=floor(u),j=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);float id=fract(j.x*7.3+j.y*3.1),r=max(.030,far*.0021),d=length((fract(u)-.2-.6*j)*1.25)/r,b=.5+.5*sin(T*(.13+.25*j.y)+id*40.);
 return mix(vec3(.10,.46,.72),id<.2?vec3(.46,.30,.86):vec3(.14,.70,.56),j.x)*exp(-d*d)*step(.62,id)*(.16+.84*b*b+1.6*wake)*exp(-far*.024);}
vec4 side(vec3 p,float s,float e){return e<.02?nz(p.xy*s):e>.98?nz(p.zy*s+.37):mix(nz(p.xy*s),nz(p.zy*s+.37),e);}
vec3 cliff(vec3 w,vec2 q,inout vec3 g,float far,float k){
 // Painted from the side, so that nothing is drawn out long on a steep wall.
 vec3 p=vec3(q.x,w.y,q.y);float e=smoothstep(.38,.62,abs(g.x)/(abs(g.x)+abs(g.z)+.001)),near=exp(-max(0.,far-5.)*.055);vec4 a=side(p,.057,e),b=side(p,.193,e),c=side(p,.631,e),d=side(p,1.87,e);
 float t=w.y*.62+5.*(a.r-.5)+1.1*(b.g-.5),bank=nz(vec2(t*.083,.31)).b,edge=smoothstep(.10,.02,abs(fract(t)-.5)*(.6+a.g)),rough=b.b*.55+c.b*.45,up=smoothstep(.55,.82,g.y);
 vec3 al=mix(vec3(.115,.120,.125),vec3(.42,.41,.38),clamp(.15+.75*(rough-.25)+.55*(bank-.35),0.,1.));al=mix(al,al*vec3(.92,.86,.62),k);al*=(.55+.75*smoothstep(.18,.55,rough))*(1.-.45*edge*near)*(1.+.30*(d.g-.5)*near);
 // It is grown over from top to bottom, and the deeper, the paler and the fewer.
 float rich=smoothstep(-40.,-9.,w.y),n=b.r*.6+c.b*.5+.25*(a.b-.4),grow_=smoothstep(.50,.62,n+.10*rich-.06),kin=fract(a.g*4.1+b.b*1.3);
 vec3 one=kin<.3?vec3(.66,.24,.34):kin<.5?vec3(.80,.42,.16):kin<.72?vec3(.46,.44,.18):kin<.86?vec3(.46,.28,.52):vec3(.76,.62,.30),weed=kin<.45?vec3(.30,.27,.09):kin<.75?vec3(.42,.20,.20):vec3(.36,.36,.14);
 one=mix(one,weed,k*.8);one=mix(vec3(.34,.40,.48),one,.25+.75*rich);al=mix(al,one*(.45+.85*c.b)*(.8+.5*d.b),grow_*(.35+.65*rich));
 // Sand and silt on every ledge.
 vec3 bank_=mix(vec3(.30,.40,.52),vec3(.74,.70,.60),rich);al=mix(al,bank_*(.72+.5*b.r),up*smoothstep(.75,.35,c.b*.6+d.b*.4+.3*b.g));
 vec3 along=normalize(vec3(-g.z,0.,g.x)+1e-4);g=normalize(g+(along*(c.r-.5+.6*(b.r-.5))+vec3(0.,1.,0.)*(c.g-.5+.5*(b.g-.5)-.35*edge)+along*(d.r-.5)*.5+vec3(0.,1.,0.)*(d.g-.5)*.4)*1.5*(.25+.75*near));return al;}
vec3 frosty(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.047),b=nz(q*mat2(.143,.096,-.096,.143)+.3),c=nz(q*mat2(.431,-.290,.290,.431)),d=nz(q*mat2(1.071,.771,-.771,1.071)+.6);float near=exp(-max(0.,far-4.)*.07),snow=smoothstep(.40,.62,a.r*.5+b.g*.5+.25*(g.y-.8)+.12*(c.r-.5));
 vec3 al=mix(vec3(.20,.27,.37),vec3(.46,.54,.64),b.b)*(.6+.8*smoothstep(.15,.55,c.b));al=mix(al,vec3(.42,.36,.56),smoothstep(.56,.70,a.g)*.5);al=mix(al,vec3(.74,.85,.95)*(.86+.24*c.r),snow);
 g=normalize(g+vec3(c.r-.5+.6*(d.r-.5),0.,c.g-.5+.6*(d.g-.5))*mix(.9,.35,snow)*near);return al*(1.+.16*(d.a-.5)*near);}
// Lava that has long been cold on top. Between the pillows it still glows, and breathes with the slowness of a sleeper.
float ridge_(vec2 q){float a=abs(nz(q*.029+.11).r-.5)*7.,b=abs(nz(q*.067+.53).g-.5)*4.6+.25;return min(a,b);}
vec3 lava(vec3 w,vec2 q,inout vec3 g,float far,float near_,out vec3 hot){vec2 j=(nz(q*.031).rg-.5)*2.2;vec4 a=nz((q+j)*.043+.2),b=nz((q+j)*mat2(.071,.022,-.022,.071)),c=nz(q*.431),d=nz(q*1.371+.3);float near=exp(-max(0.,far-5.)*.06),crease=smoothstep(.40,.16,b.b),r=ridge_(q+j);
 vec3 al=mix(vec3(.052,.050,.056),vec3(.165,.150,.150),clamp(.2+1.2*(b.b-.3)+.5*(c.r-.5),0.,1.));al*=.72+.55*c.b;al=mix(al,vec3(.30,.22,.13),smoothstep(.60,.76,a.g+.2*(c.g-.5))*.55);
 float slow=.74+.26*sin(T*.19+a.r*9.),heat=near_*smoothstep(.26,.52,a.r+.25*(near_-.5)),line=smoothstep(.20,.0,r+.06*(c.g-.5)),wide=smoothstep(.95,.0,r);
 hot=(mix(vec3(.62,.085,.012),vec3(1.,.40,.10),line*line)*line*1.25+vec3(.46,.085,.018)*wide*wide*.62)*heat*slow;al*=1.-.5*crease;
 g=normalize(g+vec3(c.r-.5+.5*(d.r-.5),0.,c.g-.5+.5*(d.g-.5))*.9*near);return al;}`;

/** On what stands round the fire, paint that is almost pure red burns: slowly, deeper and lighter, like coals nobody stirs. */
export const EMBER = `if(realm.w>.01){float f=smoothstep(.45,.95,al.r-1.6*al.g)*realm.w,s=.72+.28*sin(T*.23+w.x*.9+w.y*.7+w.z*1.1);c+=mix(vec3(.80,.10,.012),vec3(1.,.42,.10),f*f)*f*s*1.35;c+=al*mix(vec3(1.,.40,.12),vec3(1.,.62,.36),.5+.5*g.y)*exp(-max(0.,w.y+45.)*.20)*(.75-.35*g.y)*realm.w*(.86+.14*s)*1.5;}`;
/** Far away in the deep: somebody very large who passes once in a while, a curtain of living light that takes many breaths to come and to go,
 *  and wide beams from high above that are almost not there. */
export const ABYSS = `float egg(vec2 q,vec2 c,vec2 r){return length((q-c)/r)-1.;}
vec3 abyss(vec3 r,vec3 c){float y=r.y,az=atan(r.x,-r.z)+spin,cold=1.-realm.w;
 float t=fract(T*.0068),o_=smoothstep(0.,.10,t)*smoothstep(.62,.50,t);if(o_>0.){float from=floor(T*.0068)*2.4;vec2 q=vec2(az-from-6.2831853*floor((az-from)/6.2831853+.5)-mix(-.55,.62,t*1.7),y-.16-.03*sin(T*.05))/.11;float b=.05*sin(T*.55-q.x*1.6)*smoothstep(.4,-1.,q.x);q.y-=b+.06*q.x;
  float h=min(egg(q,vec2(.34,.0),vec2(.66,.185)),egg(q,vec2(-.34,.02),vec2(.72,.095)));vec2 k=q-vec2(-1.02,.03+b);h=min(h,egg(vec2(k.x+abs(k.y)*.9,abs(k.y)),vec2(.0,.085),vec2(.055,.13)));vec2 f=q-vec2(.42,-.12);f=vec2(f.x*.8+f.y*.6,f.y*.8-f.x*.6);h=min(h,egg(f,vec2(-.02,-.13),vec2(.055,.19)));c*=1.-.24*o_*smoothstep(.36,-.42,h);}
 float e=pow(max(0.,sin(T*.045+az*.35)),3.)*cold;if(e>.002){float f=nb(vec2(az*.4774648+y*.10+T*.0016,.45)).r*.75+nb(vec2(az*1.4323945-y*.16-T*.0030,.12)).b*.45,g=smoothstep(.42,.98,f)*(.7+.6*nb(vec2(az*3.3422538+T*.002,.8)).r),h=smoothstep(-.06,.05,y-.03*f)*smoothstep(.40,.06,y);c+=vec3(.06,.30,.34)*g*h*e*.34;}
 float up=max(0.,y),b=nb(vec2(az*.6366198+T*.0011,.31+up*.05)).b*.65+nb(vec2(az*1.9098593-T*.0014,.72)).r*.5;c+=lit*smoothstep(.46,.92,b)*smoothstep(-.05,.45,y)*(1.-.5*up)*.17*mix(.35,1.,cold);
 return c;}`;
