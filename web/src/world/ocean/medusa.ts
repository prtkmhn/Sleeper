import { COMMON } from '../ride/realm';

// The first surface is the exumbrella, the second the inner face. Four oral
// arms and individual marginal tentacles attach to the deformed surfaces.
export const medusa: [string, string] = [
  `${COMMON}
uniform mat3 V,M;
uniform vec3 C,cam;
uniform float asp,F,S,ph,kind,seed,fine,sort;
uniform vec4 shape,limbs;
uniform vec2 grid,segments;
out vec3 w,n;
out vec2 uv;
out float inside,thin;
flat out float part;
float h(float i){return fract(sin(127.1*i+311.*seed)*43758.545);}
vec4 project(vec3 p){vec3 e=V*(p-cam);return vec4(e.x*F/asp,e.y*F,-e.z-.2,-e.z);}
float pulse(float u){
 float t=fract(u*.159155);
 return smoothstep(.02,.30,t)*(1.-smoothstep(.31,.93,t));
}
vec3 tissue(float v,float a,float at){
 // Lappets round the margin, eight and never two alike.
 float hem=smoothstep(.70,1.,v),lap=pow(abs(cos(4.*a+.2*sin(a*3.+seed*6.))),.7),fold=lap*1.7-1.+.25*sin(a*5.+seed*9.);
 // The leading edge curls after the bell contracts. Radial muscle
 // tension relaxes over most of the refill, with a travelling fold.
 float c=pulse(at-.95*v*v+.16*sin(2.*a+seed*6.)),t=v*shape.z;
 float r=shape.x*sin(t),y=shape.y*cos(t);
 if(sort>1.5){
  // Ctenophore. Oval cross section and a quiet furrow at each pair of rows.
  r*=1.+.11*cos(a*2.)+.035*cos(a*8.)+.018*sin(T*.83+v*4.+a);
  r*=1.-.07*v+.19*seed*cos(t);
  float lobe=smoothstep(.50,.89,v)*sin(t)*(.065+.16*seed);
  y-=lobe*(.38+.26*cos(2.*a));
  r+=lobe*.19*cos(2.*a);
  y+=.01*sin(a*2.+at*.25)*sin(t);
 }else{
  float curl=hem*(c-pulse(at-1.5));
  // Open it lies flat and wide, closed it stands high and narrow. The margin, thin as it is, comes last and tucks under.
  r*=(1.05-.36*c*v*v-.15*curl)*(1.+.020*hem*fold*shape.w+.020*sin(3.*a+at*.25));
  y=y*(.70+.22*seed+.36*c*(1.-.4*v))-shape.y*hem*(.075*fold+.36*c+.20*curl)*shape.w;
  r*=1.+.045*sin(2.*a+seed*7.)*v;
  y+=.012*sin(a+seed*5.+at*.5)*v;
 }
 // The two surfaces share a margin. The apex has the thickest gel.
 if(inside>.5){
  if(sort>1.5){r*=.46+.12*cos(a*2.);y*=.8;}
  else{r*=.90+.10*hem;y-=shape.y*(.40-.08*c)*(1.-hem)*cos(t*.76);}
 }
 return vec3(r*cos(a),y,r*sin(a));
}
vec3 drift(vec3 p,float d){
 float t=T*.69+seed*46.-d*3.;
 p.xz+=d*vec2(.12*sin(t)+.08*sin(t*1.23+d*4.),.14*cos(t*.87));
 // What hangs from it is drawn out behind its way.
 return C+M*p*S-wind*S*d*(.75+.5*d);
}
vec3 filament(float i,float s){
 float own=h(i+3.),a=(i+.7*h(i))/limbs.y*6.283185;
 float l=limbs.w*(sort>1.5?.42+.35*own:.34+1.05*own*own),d=s*l;
 if(sort>1.5){
  vec3 p=tissue(.86,a,ph);p.xz*=.55;
  p.xz+=d*vec2(.24*sin(a*5.+T*.5-s*5.)+.10*sin(s*11.-T*.8+i),.24*cos(a*3.+s*4.+T*.43));
  p.y-=d*(1.-.12*s);return drift(p,d);
 }
 // The margin pulls at it and each piece does a little later what the margin did: so a wave runs down to its tip.
 inside=0.;
 vec3 rim=tissue(.996,a,ph),late=tissue(.996,a,ph-.35-s*(1.7+own));
 float free=smoothstep(0.,.35,s);
 vec3 p=vec3(mix(rim.xz,late.xz,free),mix(rim.y,late.y,free*.8)).xzy;
 p.xz*=1.-.16*s;
 p.xz+=l*s*s*vec2(.20*sin(a*5.+T*.6-s*(4.+3.*own)),.20*cos(a*3.+T*.52-s*4.6+own*6.));
 p.y-=d;
 return drift(p,d);
}
// An arm under the mouth: a soft rib, and on both sides of it a lip that is much too long for it and lies in uneven frills.
vec3 arm(float j,float u,float x){
 float o=h(j+5.),l=limbs.z*(.62+.55*o+.2*seed),d=u*l,beat=T*(.55+.2*o)-d*5.+j*1.7;
 float a=j*1.570796+seed*6.+.5*(h(j)-.5)+u*(.5+.9*o);
 vec3 e=vec3(cos(a),0.,sin(a)),b=vec3(-e.z,0.,e.x);
 float late=pulse(ph-.8-d*3.2),wide=.098*pow(sin(3.1416*(.16+.80*u)),.8)*(1.-.45*u)*(.75+.5*h(j+9.));
 float some=.55+.45*sin(u*7.3+j*2.4+seed*20.),big=sin(u*16.+2.4*sin(u*5.+j)+beat+x*.7),small=sin(u*31.+j*5.-beat*.8+x*1.2);
 float m=x*x*sign(x+1e-5);
 vec3 p=e*(.040+.05*sin(u*3.1)+.05*u+.11*u*late)+vec3(.07*u*u*sin(beat*.8),shape.y*.20-d*(1.-.19*late),.07*u*u*cos(beat*.7));
 // The lips stand off to the outside like a gutter, and the frill bends them to and fro.
 p+=b*x*wide*(1.-.22*abs(x)*(1.+small))+e*wide*x*x*(.40+some*(.72*big+.20*small));
 p.y+=wide*x*x*some*(.24*cos(u*16.+2.4*sin(u*5.+j)+beat)+.10*small)+.02*m;
 return p;
}
void main(){
 float i=float(gl_InstanceID),k=float(gl_VertexID>>1),edge=float(gl_VertexID&1);
 float u=k/grid.y,side=edge*2.-1.;
 // At distance the four arms, fringe and double shell all use
 // the same strip length. Pack them together in back-to-front order.
 part=kind;
 if(kind>3.5){
  part=float(gl_VertexID>>14);
  i=float((gl_VertexID>>7)&127);
  k=float((gl_VertexID&127)>>1);
  u=k/(part>1.5?segments.x:part>.5?segments.y:grid.y);
 }else if(kind>2.5){
  float fringe=ceil(limbs.y/3.),arms=limbs.z>0.?4.:0.;
  if(i<fringe)part=2.;
  else if(i<fringe+arms){part=1.;i-=fringe;}
  else{part=0.;i-=fringe+arms;}
 }
 thin=1.;inside=0.;
 if(part<.5){
  inside=step(grid.x,i);
  float v=(mod(i,grid.x)+edge)/grid.x,a=u*6.283185;
  vec3 b=tissue(v,a,ph);
  float t=clamp(v,.01,.99);
  vec3 dx=tissue(t+.009,a,ph)-tissue(t-.009,a,ph),dz=tissue(t,a+.016,ph)-tissue(t,a-.016,ph);
  n=M*normalize(cross(dz,dx));uv=vec2(v,a);w=drift(b,0.);
  gl_Position=project(w);
 }else if(part<1.5){
  // Near by each arm is two strips from its rib to its lips, further off only one across.
  float x=kind>3.5?edge*(i>3.5?-1.:1.):side,j=mod(i,4.),l=limbs.z;
  vec3 p=arm(j,u,x),du=arm(j,u+.008,x)-p,dx=arm(j,u,x+.05)-p;
  n=M*normalize(cross(du,dx)+vec3(0.,1e-7,0.));uv=vec2(u,x);w=drift(p,u*l);gl_Position=project(w);
 }else{
  w=filament(i,u);vec4 a=project(w),b=project(filament(i,u+.02));
  vec2 d=b.xy/max(.1,b.w)-a.xy/max(.1,a.w);
  d=length(d)>.00001?normalize(d):vec2(0.,1.);
  float width=(sort>1.5?.0045:.0036)*S*(1.-.72*u)*F/max(.2,a.w),r=max(width,fine);
  thin=width/r;
  a.xy+=vec2(-d.y/asp,d.x)*side*r*a.w;
  uv=vec2(u,side);n=vec3(0.,1.,0.);gl_Position=a;
 }
}`,
  `${COMMON}
uniform vec3 cam,tone,core;
uniform float seed,on,sort,shown,ph;
in vec3 w,n;
in vec2 uv;
in float inside,thin;
flat in float part;
out vec4 o;
void main(){
 vec3 e=cam-w;float dist=length(e);e/=dist;
 vec3 g=normalize(n);
 float v=uv.x,a=uv.y,edge=pow(1.-min(1.,abs(dot(g,e))),2.1);
 float fade=shown*exp(-.058*max(0.,dist-4.))*smoothstep(.5,2.,dist);
 float crown=.5+.5*g.y,soft=exp(-dot(lamp-w,lamp-w)*.24);
 vec3 pearl=mix(vec3(.58,.87,.87),vec3(1.,.69,.53),seed*.89);
 vec3 tissue=mix(tone,pearl,.65);
 vec3 key=vec3(.42,.45,.50)+lit*.41+vec3(1.,.62,.32)*soft*.38;
 vec3 color;float alpha;
 // Its own note, or a finger: the light comes from what lies inside it, not from the whole of it.
 float song=clamp((on-.84)*1.25,0.,1.);
 if(part<.5){
  float fineDetail=1.-smoothstep(6.,15.,dist);
  float shine=pow(max(0.,dot(g,normalize(e+vec3(.28,1.,.12)))),24.);
  if(sort>1.5){
   float row=pow(.5+.5*cos(a*8.),9.)*smoothstep(.06,.23,v)*(1.-smoothstep(.76,.95,v));
   float wave=v*59.-T*(2.6+.57*seed)+seed*8.+sin(a*2.);
   float paddles=.52+.31*sin(wave)*fineDetail;
   vec3 refractLight=.69+.27*cos(vec3(0.,2.,3.9)+v*13.-T*.91+a*2.);
   float gut=inside*exp(-49.*(v-.47)*(v-.47))*(.6+.4*cos(a*2.));
   // Pale pharynx narrows toward the apical pole, comb rows stay clear.
   float canal=inside*pow(.5-.5*cos(2.*a),7.)*smoothstep(.32,.82,v);
   color=key*mix(tissue,core,gut*.69)+refractLight*row*paddles*.74+.34*shine+.12*canal;
   color+=refractLight*row*paddles*song*.7+core*gut*song*.5;
   alpha=.055+edge*.30+row*paddles*.46*(1.+.6*song)+.22*gut+.13*canal;
  }else{
   float rim=smoothstep(.86,.995,v),face=max(.10,abs(dot(g,e)));
   // As much light stays in it as there is gel on the way through it: much in the crown, hardly any at the margin.
   float gel=mix(.05,1.,pow(max(0.,1.-v*v),.8)),deepIn=(1.-exp(-.094*gel/pow(face,.8)-.040/face))*(.88+.12*sin(a*5.+v*7.+seed*20.)*sin(v*11.-a*3.));
   float tributary=smoothstep(.40,.83,v)*(.14+.13*sin(v*8.+seed));
   float branches=.10*sin(9.*v+4.*a+seed*5.)*smoothstep(.41,.92,v)+.03*sin(31.*v+a*3.);
   float rib=abs(fract(a*2.54648+branches+.5)-.5);
   float canal=exp(-260.*rib*rib)+.62*exp(-340.*pow(abs(rib-tributary),2.));
   canal*=smoothstep(.24,.58,v)*fineDetail*inside;
   // Fine muscle under the bell: it shows where it draws together.
   float muscle=inside*fineDetail*smoothstep(.45,.8,v)*(1.-rim)*(.5+.5*sin(a*61.+3.*sin(v*9.+a*2.)));
   // Four open horseshoes in the gastric pockets, viewed through the cap. Not two of them are alike.
   float quarter=floor(a*.63662+seed),angle=(fract(a*.63662+seed)-.5)*1.570796,odd=fract(sin(quarter*12.9+seed*78.)*43758.5);
   vec2 p=v*vec2(cos(angle),sin(angle))-vec2(.30+.05*odd,0.);
   float turned=(odd-.5)*.9;p=mat2(cos(turned),sin(turned),-sin(turned),cos(turned))*p;
   float ruffle=.012*sin(atan(p.y,p.x)*9.+odd*6.),h=length(p*vec2(1.15,1.))-(.115+.03*odd)-ruffle;
   float gonad=(exp(-520.*h*h)+.30*exp(-60.*h*h))*smoothstep(-.15,-.03,p.x)*inside*(1.-step(.5,sort));
   float dots=smoothstep(.93,1.,sin(a*37.+seed*30.)*sin(v*41.+a*5.))*(1.-inside)*fineDetail*smoothstep(.1,.4,v)*(1.-rim);
   vec3 warm=mix(vec3(.96,.58,.42),vec3(.86,.52,.80),fract(seed*3.7));
   color=mix(tissue,vec3(1.,.96,.88),.26+.20*gel)*key*(.72+.34*crown);
   color+=key*pearl*(.55*edge+.35*canal+.12*muscle+.22*rim+.25*dots);
   // The lamp and the light from above shine through the gel and come out warm on the other side.
   color+=vec3(1.,.72,.50)*soft*gel*.20+lit*.10*pow(max(0.,-dot(g,sun)),2.);
   color=mix(color,warm*(key*.75+.25),min(.85,gonad))+.36*shine*gel;
   color+=warm*song*(.75*gonad+.45*canal+.22*rim);
   alpha=deepIn*(1.-inside*.55)+.20*edge+.13*canal+.05*muscle+.50*gonad+.10*rim*(.6+.4*cos(a*8.))+.10*dots+.18*shine;
  }
 }else if(part<1.5){
  float x=abs(a),fringe=smoothstep(.55,1.,x),face=max(.16,abs(dot(g,e))),grain=.5+.5*sin(v*137.+a*19.)*sin(v*61.-a*31.);
  color=mix(tissue,vec3(1.,.95,.92),.55)*key*(.92+.42*fringe+.25*(1.-face)+.12*grain*fringe);
  color+=vec3(1.,.72,.50)*soft*.12;
  // Thin as it is one sees through it. Where it is seen from the edge, and at its lips, it is denser.
  alpha=(.15+.15/(.35+face)*.6+.24*fringe+.10*exp(-30.*a*a))*(1.-smoothstep(.55,1.,v))*smoothstep(0.,.05,v);
 }else{
  color=tissue*key*1.2;alpha=(sort>1.5?.44*smoothstep(0.,.16,v):.46)*thin*(1.-v*v);
 }
 color+=vec3(.30,.19,.11)*max(0.,on-.65);
 alpha=clamp(alpha*fade,0.,.88);
 o=vec4(color*alpha,alpha);
}`,
];
