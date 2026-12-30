// What the ground is made of below the shelf and far out, and what shows far away in the deep. Only GLSL: water.ts lays it into its shaders.
import { realm as DEEP } from '../ride/realms/deep';
import { swap } from './swap';

/** The floors below: silt in the deep, the rock of the walls, frost under the ice, lava round the fire. `g` is the normal in the world, east, up and south. */
export const BEDS = swap(DEEP.floor!, ['vec3 floor_(', 'vec3 silty('], ['q.x*1.6+', 'q.x*1.602212+']) + `
// What lies on the ground right before the eye: stones, shells and grit, each with its own light and a shadow under it, small ripples in the sand between them,
// and turf where things grow. n: how many squares to a metre, much: how many of them hold something.
void strew(vec2 q,float n,float much,float show_,inout vec3 al,inout vec3 g){vec2 u=q*n,i=floor(u),m=mod(i,1000.*n),h=fract(sin(vec2(dot(m,vec2(127.1,311.7)),dot(m,vec2(269.5,183.3))))*43758.5453);float id=fract(h.x*9.7+h.y*5.3),e=fract(h.x*23.1+h.y*17.9);if(id>much)return;
 float r=.10+.17*e*e,a=h.x*6.283,c=cos(a),d_=sin(a);vec2 o=fract(u)-.5-(h-.5)*(.94-2.*r),p=vec2(o.x*c+o.y*d_,o.y*c-o.x*d_);bool shell=e<.42&&h.y<.62;p.y*=shell?1.15:1.25+.5*h.y;float t=atan(p.y,p.x),l=length(p)/(r*(1.+(shell?.05*cos(t*9.):.10*sin(t*3.+h.x*9.)+.06*sin(t*5.+h.y*20.))));
 float in_=smoothstep(1.,.80,l)*show_,shade_=smoothstep(1.55,.85,length(o-vec2(.05,-.07)*r*5.)/r)*show_;al*=1.-.42*shade_;
 vec3 b=shell?mix(vec3(.86,.78,.68),vec3(.84,.58,.52),h.x)*(.82+.26*smoothstep(-.3,.5,cos(atan(p.y,p.x+r*.95)*22.)))*(.86+.22*cos(l*9.+h.y*6.)):mix(mix(vec3(.46,.44,.42),vec3(.70,.64,.55),h.x),vec3(.40,.34,.40),step(.72,h.y))*(.78+.45*nz(u*.21+h).b);
 al=mix(al,b*(.80+.25*(1.-l)),in_);g=normalize(g+vec3(o.x,0.,o.y)/r*in_*.95*min(1.,l*1.3));}
void close_(vec2 q,float far,float s,float k,inout vec3 al,inout vec3 g){float show_=smoothstep(11.,6.,far);if(show_<=0.)return;vec4 a=nz(q*.071+.2),b=nz(q*.633),c=nz(q*2.417);float near=smoothstep(7.,3.,far),bare=s*(1.-k);
 float w=q.y*56.548668+q.x*12.566371+9.*(a.r-.5)+5.*(b.g-.5),rip=smoothstep(.42,.58,a.b*.5+b.r*.5)*bare*near;al*=1.+.10*sin(w)*rip;g=normalize(g+vec3(.05,0.,.22)*cos(w)*rip);
 float turf=(1.-bare)*smoothstep(.40,.58,b.b*.6+c.b*.4);al*=1.+(c.r-.5)*.9*show_*(1.-.6*bare);al=mix(al,al*mix(vec3(1.10,1.02,.72),vec3(.98,1.,.74),k)*(.66+.70*c.b),turf*show_*.7);g=normalize(g+vec3(c.r-.5,0.,c.g-.5)*(1.1-.6*bare)*show_);
 float some=smoothstep(.30,.62,a.g);strew(q,2.,.16+.26*some,show_,al,g);strew(q+3.7,5.,.10+.34*some*(.5+b.g),near,al,g);}
// Small living lights that sit on the ground and on the walls. Each breathes in its own time, and wakes when the ring of a touch goes by. They never get smaller than you can see.
vec3 lights(vec2 u,float far,float wake){vec2 k=mod(floor(u),800.),j=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);float id=fract(j.x*7.3+j.y*3.1),r=max(.045,far*.0042),d=length((fract(u)-.2-.6*j)*1.25)/r,b=.5+.5*sin(T*(.13+.25*j.y)+id*40.);
 return mix(vec3(.10,.46,.72),id<.2?vec3(.46,.30,.86):vec3(.14,.70,.56),j.x)*exp(-d*d)*step(.62,id)*(.30+1.1*b*b+1.6*wake)*exp(-far*.018);}
vec4 side(vec3 p,float s,float e){return e<.02?nz(p.xy*s):e>.98?nz(p.zy*s+.37):mix(nz(p.xy*s),nz(p.zy*s+.37),e);}
vec3 cliff(vec3 w,vec2 q,inout vec3 g,float far,float k){
 // Painted from the side, so that nothing is drawn out long on a steep wall. The large shapes carry it, the small ones only show close by.
 vec3 p=vec3(q.x,w.y,q.y);float e=smoothstep(.38,.62,abs(g.x)/(abs(g.x)+abs(g.z)+.001)),near=exp(-max(0.,far-5.)*.075),mid=exp(-max(0.,far-9.)*.030);vec4 o_=side(p,.021,e),a=side(p,.057,e),b=side(p,.193,e),c=side(p,.631,e),d=side(p,1.87,e);
 // Ribs and gullies from top to bottom, cut by ledges that run round the whole wall: light lies on them, and under each it is dark.
 float x=mix(p.x,p.z,e),t=w.y*.31+3.4*(o_.r-.5)+1.3*(a.g-.5),step_=fract(t),ledge=smoothstep(.80,.97,step_)*(1.-smoothstep(.97,1.,step_)),under=smoothstep(.0,.10,step_)*smoothstep(.62,.06,step_),rib=nz(vec2(x*.071+.05*(a.r-.5),w.y*.011+.5)).b*.62+nz(vec2(x*.173+.1*(b.r-.5),w.y*.027)).r*.38,rough=b.b*.55+c.b*.45,up=smoothstep(.55,.82,g.y);
 float body_=clamp(.5+1.7*(rib-.40)+.55*(rough-.40)*mid,0.,1.);vec3 al=mix(vec3(.21,.225,.245),vec3(.64,.615,.56),body_);al=mix(al,al*vec3(.96,.92,.74),k);al*=(1.-.38*under*(.4+.6*mid))*(1.+.30*(d.g-.5)*near);
 // It is grown over in large gardens with bare rock between them, and the deeper, the paler and the fewer.
 float rich=smoothstep(-40.,-9.,w.y),n=a.b*.62+b.r*.38+.22*(c.b-.4)*mid,grow_=smoothstep(.44,.60,n+.12*rich-.05+.10*ledge),kin=fract(o_.g*3.7+a.r*2.3);
 vec3 one=mix(mix(vec3(.62,.27,.34),vec3(.74,.43,.20),smoothstep(.25,.40,kin)),mix(vec3(.44,.40,.20),vec3(.48,.30,.50),smoothstep(.70,.85,kin)),smoothstep(.48,.62,kin)),weed=mix(vec3(.31,.29,.10),vec3(.40,.24,.17),smoothstep(.4,.7,kin));
 one=mix(one,weed,k*.60);one=mix(vec3(.32,.38,.45),one,.20+.80*rich);al=mix(al,one*mix(.72,.42+.95*c.b,mid)*(1.+.5*(d.b-.4)*near)*(1.-.35*under),grow_*(.35+.55*rich));
 // Sand and silt on every ledge.
 vec3 bank_=mix(vec3(.30,.40,.52),vec3(.74,.70,.60),rich);al=mix(al,bank_*(.72+.5*b.r),max(up*smoothstep(.75,.35,c.b*.6+d.b*.4+.3*b.g),ledge*.55*smoothstep(.62,.40,b.b)));al*=mix(1.75,1.12,smoothstep(-30.,-6.,w.y));
 vec3 along=normalize(vec3(-g.z,0.,g.x)+1e-4);g=normalize(g+along*(rib-.40)*2.2+vec3(0.,1.,0.)*(ledge*.9-under*.35)+(along*((c.r-.5)*mid+.6*(b.r-.5))+vec3(0.,1.,0.)*((c.g-.5)*mid+.5*(b.g-.5)))*1.1+(along*(d.r-.5)*.5+vec3(0.,1.,0.)*(d.g-.5)*.4)*1.5*near);return al;}
vec3 frosty(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.047),b=nz(q*mat2(.143,.096,-.096,.143)+.3),c=nz(q*mat2(.431,-.290,.290,.431)),d=nz(q*mat2(1.071,.771,-.771,1.071)+.6);float near=exp(-max(0.,far-4.)*.07),snow=smoothstep(.40,.62,a.r*.5+b.g*.5+.25*(g.y-.8)+.12*(c.r-.5));
 vec3 al=mix(vec3(.36,.46,.58),vec3(.60,.70,.78),smoothstep(.2,.6,b.b*.6+c.b*.4));al=mix(al,vec3(.52,.50,.72),smoothstep(.56,.70,a.g)*.35);al=mix(al,vec3(.80,.90,.97)*(.90+.18*c.r),snow);
 // The stream has combed the snow into low waves.
 float comb=sin(q.x*.892212+q.y*2.136283+6.*(b.r-.5)+3.*(a.g-.5));al*=1.+.07*comb*snow*near;g.xz+=vec2(.05,.12)*cos(q.x*.892212+q.y*2.136283+6.*(b.r-.5)+3.*(a.g-.5))*snow*near;
 g=normalize(g+vec3(c.r-.5+.6*(d.r-.5),0.,c.g-.5+.6*(d.g-.5))*mix(.7,.30,snow)*near);return al*(1.+.16*(d.a-.5)*near);}
// Lava that has long been cold on top: plates of black crust that lie on something warm. Where two of them part it glows, here a hair wide, there a hand,
// and the warmth wanders from seam to seam as slowly as a sleeper breathes.
vec2 seam(vec2 u){vec2 k=floor(u),f=u-k,near_=vec2(0.);float a=9.,e=9.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),c=k+g,o=fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453),r=g+o*.86+.07-f;float d=dot(r,r);if(d<a){e=a;a=d;near_=c;}else if(d<e)e=d;}
 return vec2((sqrt(e)-sqrt(a)),fract(sin(dot(near_,vec2(41.3,289.1)))*43758.5453));}
vec3 lava(vec3 w,vec2 q,inout vec3 g,float far,float near_,out vec3 hot){vec2 j=(nz(q*.047).rg-.5)*2.6+(nz(q*.211).gr-.5)*.7;vec4 a=nz(q*.043+.2),b=nz(q*mat2(.171,.052,-.052,.171)),c=nz(q*.431),d=nz(q*1.371+.3);float near=exp(-max(0.,far-5.)*.06),warm=heat(q)*near_;
 vec2 big=seam((q+j)*.43),small=seam((q+j*1.3)*1.31+7.);float r=big.x,s=small.x,rough=c.r-.5+.6*(d.r-.5);
 // Every plate is a pillow: high in its middle, falling to its seams.
 float dome=smoothstep(.0,.55,r),ash=smoothstep(.52,.74,a.g+.3*(c.g-.5)+.15*big.y);
 vec3 al=mix(vec3(.058,.056,.066),vec3(.21,.195,.20),clamp(.25+.9*(b.b-.3)+.7*rough+.35*(big.y-.5),0.,1.));al*=(.55+.60*dome)*(.78+.5*c.b);al=mix(al,vista.x>.5?vec3(.150,.200,.250):vec3(.34,.255,.17),ash*.5*dome);vec3 coal=vista.x>.5?vec3(.60,.205,.045):vec3(.46,.078,.016);
 float slow=.70+.30*sin(T*.21+a.r*11.+q.x*.35)*sin(T*.13+a.g*9.),width=mix(.05,.24,warm)*(.6+.9*b.g),line=smoothstep(width,.0,r+.10*rough),fine_=smoothstep(.13*warm+.02,.0,s+.10*rough)*smoothstep(.45,.85,warm)*smoothstep(26.,9.,far),wide=exp(-r*mix(9.,3.4,warm)),core=line*line*smoothstep(.45,.95,warm);
 hot=(coal*line+vec3(.80,.40,.12)*core*.9+coal*fine_*.66+(vista.x>.5?vec3(.19,.060,.020):vec3(.25,.070,.022))*wide*.75)*(.12+1.25*warm)*slow*1.2;
 g=normalize(g+vec3(rough,0.,c.g-.5+.6*(d.g-.5))*1.1*near);al*=1.+.4*(dome-.5)*near;return al;}`;

/** The ground of a world with a country of its own: pale sand combed into long soft waves by the one current, with a low moss in the hollows. */
export const DUNE = `vec3 dune(vec2 q,inout vec3 g,float far){vec4 a=nz(q*.023),b=nz(q*.071+.3),c=nz(q*.433),d=nz(q*1.571);float near=exp(-max(0.,far-3.)*.085),fine_=exp(-max(0.,far-2.)*.30);
 float w=q.y*2.136283+q.x*.892212+9.*(a.r-.5)+4.*(b.g-.5),moss=smoothstep(.50,.72,b.b*.62+a.g*.30+.22*(c.r-.5)),comb=near*(1.-moss)*smoothstep(.30,.55,b.r);
 vec3 al=mix(soil[0].rgb,soil[1].rgb,smoothstep(.25,.75,a.b*.5+b.r*.5));al*=1.+.075*sin(w)*comb+.16*(c.g-.5)*near+.20*(d.r-.5)*fine_;
 al=mix(al,mix(soil[2].rgb*vec3(.48,.60,.72),soil[2].rgb,c.b*.6+d.g*.4),moss*.80);al=mix(al,soil[1].rgb*vec3(1.16,.86,.92),smoothstep(.70,.80,c.r+.25*(d.b-.5))*moss*.5*near);
 g=normalize(g+vec3(.10,0.,.24)*cos(w)*comb*.62+vec3(c.r-.5,0.,c.g-.5)*(.34+.5*moss)*near+vec3(d.r-.5,0.,d.g-.5)*.40*fine_);return al;}`;

/** What stands round the fire: paint that is almost pure red burns, slowly, like coals nobody stirs, and the glow of the ground lies on the foot of everything. */
export const EMBER = `if(part==4.&&realm.y>.01&&vista.x<.5){float k=max(0.,dot(g,e));c+=mix(vec3(.02,.12,.18),vec3(.36,.62,.56),k*k)*realm.y*(.72+.28*sin(T*.31+w.x*.7+w.z*.9));}
 if(realm.w>.01){float f=smoothstep(.50,.90,al.r-1.6*al.g)*realm.w,s=.72+.28*sin(T*.23+w.x*.9+w.y*.7+w.z*1.1),k=heat(place(w));c*=1.-.35*realm.w;c+=mix(vista.x>.5?vec3(.95,.34,.06):vec3(.80,.10,.012),vec3(1.,.42,.10),f*f)*f*s*1.5;
 c+=(al*.85+.03)*vec3(1.,.42,.14)*exp(-max(0.,w.y+45.8)*.30)*(.72-.45*g.y)*(.35+1.5*k)*realm.w*(.86+.14*s)*1.7;}`;
/** Far away in the deep: somebody very large who passes once in a while, a curtain of living light that takes many breaths to come and to go,
 *  and wide beams from high above that are almost not there. */
export const ABYSS = `float egg(vec2 q,vec2 c,vec2 r){return length((q-c)/r)-1.;}
vec3 passer(vec3 r){float y=r.y,az=atan(r.x,-r.z)+spin,c=1.,t=fract(T*.0068),o_=smoothstep(0.,.10,t)*smoothstep(.62,.50,t);if(o_>0.){float from=floor(T*.0068)*2.4;vec2 q=vec2(az-from-6.2831853*floor((az-from)/6.2831853+.5)-mix(-.55,.62,t*1.7),y-.16-.03*sin(T*.05))/.11;float b=.05*sin(T*.55-q.x*1.6)*smoothstep(.4,-1.,q.x);q.y-=b+.06*q.x;
  float h=min(egg(q,vec2(.34,.0),vec2(.66,.185)),egg(q,vec2(-.34,.02),vec2(.72,.095)));vec2 k=q-vec2(-1.02,.03+b);h=min(h,egg(vec2(k.x+abs(k.y)*.9,abs(k.y)),vec2(.0,.085),vec2(.055,.13)));vec2 f=q-vec2(.42,-.12);f=vec2(f.x*.8+f.y*.6,f.y*.8-f.x*.6);h=min(h,egg(f,vec2(-.02,-.13),vec2(.055,.19)));c*=1.-.24*o_*smoothstep(.36,-.42,h);}return vec3(c);}
vec3 abyss(vec3 r,vec3 c){float y=r.y,az=atan(r.x,-r.z)+spin,cold=1.-realm.w;c*=passer(r);
 float e=pow(max(0.,sin(T*.045+az*.35)),3.)*cold;if(e>.002){float f=nb(vec2(az*.4774648+y*.10+T*.0016,.45)).r*.75+nb(vec2(az*1.4323945-y*.16-T*.0030,.12)).b*.45,g=smoothstep(.42,.98,f)*(.7+.6*nb(vec2(az*3.3422538+T*.002,.8)).r),h=smoothstep(-.06,.05,y-.03*f)*smoothstep(.40,.06,y);c+=vec3(.06,.30,.34)*g*h*e*.34;}
 float up=max(0.,y),b=nb(vec2(az*.6366198+T*.0011,.31+up*.05)).b*.65+nb(vec2(az*1.9098593-T*.0014,.72)).r*.5;c+=lit*smoothstep(.46,.92,b)*smoothstep(-.05,.45,y)*(1.-.5*up)*.17*mix(.35,1.,cold);
 if(realm.w>.01){float a_=nb(vec2(az*.6366198+.3,.17+T*.0009)).b*.7+nb(vec2(az*1.9098593-T*.0006,.61)).r*.45;c+=vec3(.52,.165,.050)*realm.w*exp(-abs(y+.03)*6.5)*(.25+1.1*smoothstep(.36,.80,a_))*(.88+.12*sin(T*.17+az*3.));}
 return c;}`;

/** The ground of a world of the shelf with a light of its own (vistas/kind.ts, Shore): clean sand that the swell has combed, and two living carpets with a soft, clear edge. */
export const MEADOW = `vec3 meadow(vec2 q,inout vec3 g,float far){vec4 a=nz(q*.019+.1),b=nz(q*.061+.3),c=nz(q*.297),d=nz(q*1.337);float near=exp(-max(0.,far-4.)*.060),fine_=exp(-max(0.,far-2.5)*.16);
 float f=b.b*.60+a.g*.40+.16*(c.r-.5),grown=smoothstep(.70-.42*shore[2].w,.76-.42*shore[2].w,f+.05*(d.r-.5)),k=nz(q*.047+.66).r*.62+a.b*.38+.14*(c.g-.5),crusty=smoothstep(.72-.42*shore[3].w,.77-.42*shore[3].w,k+.05*(d.g-.5))*(1.-.7*grown);
 // Ripples: long ones first, and close by the small ones that lie across them.
 float w=q.y*4.523893+q.x*1.256637+7.*(a.r-.5)+4.5*(b.g-.5)+1.3*(c.b-.4),s=sin(w)+.28*sin(2.*w+.6),comb=shore[0].w*near*smoothstep(.28,.50,b.r)*(1.-grown)*(1.-crusty),v=q.y*13.571680-q.x*4.523893+5.*(b.g-.5)+2.*(c.r-.5);
 vec3 al=mix(shore[1].rgb,shore[0].rgb,smoothstep(.22,.70,a.b*.45+b.r*.55));al*=1.+.17*s*comb+.05*sin(v)*comb*fine_+.10*(c.g-.5)*near+.12*(d.a-.5)*fine_;
 // The carpets are soft and thick: darker where they part, lit on every tuft.
 float tuft=smoothstep(.25,.72,d.b*.55+c.b*.45),rim=grown*(1.-grown)*4.;al=mix(al,shore[2].rgb*mix(.62,1.18,mix(.5,tuft,.35+.65*near))*(.86+.30*c.r),grown*.94);al*=1.-.18*rim*near;
 al=mix(al,shore[3].rgb*mix(.72,1.14,mix(.5,tuft,.35+.65*near)),crusty*.82);
 // A few shells and small stones, no more than a hand has thrown.
 vec2 u=q*1.7,i=floor(u),m=mod(i,1700.),h=fract(sin(vec2(dot(m,vec2(127.1,311.7)),dot(m,vec2(269.5,183.3))))*43758.5453);vec2 o=fract(u)-.5-(h-.5)*.6;float l=length(o*vec2(1.,1.25+.5*h.y))/(.05+.07*h.x);if(h.y>.80){float in_=smoothstep(1.,.78,l)*fine_*(1.-grown);al*=1.-.28*smoothstep(1.6,.9,l)*fine_*(1.-grown);al=mix(al,mix(vec3(.93,.86,.80),shore[3].rgb,step(.55,h.x))*(.85+.2*(1.-l)),in_);g=normalize(g+vec3(o.x,0.,o.y)*9.*in_);}
 g=normalize(g+vec3(.10,0.,.34)*cos(w)*comb+vec3(c.r-.5,0.,c.g-.5)*(.25+1.1*max(grown,crusty))*near+vec3(d.r-.5,0.,d.g-.5)*(.15+1.3*grown)*fine_);return al;}`;
