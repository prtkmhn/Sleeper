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
vec3 tissue(float v,float a){
 float hem=smoothstep(.68,1.,v),fold=cos(8.*a+.16*sin(ph))+.22*cos(16.*a+seed);
 // The leading edge curls after the bell contracts. Radial muscle
 // tension relaxes over most of the refill, with a travelling fold.
 float c=pulse(ph-.83*v*v+.11*sin(3.*a+seed*6.)),t=v*shape.z;
 float r=shape.x*sin(t),y=shape.y*cos(t);
 if(sort>1.5){
  // Ctenophore. Oval cross section and a quiet furrow at each pair of rows.
  r*=1.+.11*cos(a*2.)+.035*cos(a*8.)+.018*sin(T*.83+v*4.+a);
  r*=1.-.07*v+.19*seed*cos(t);
  float lobe=smoothstep(.50,.89,v)*sin(t)*(.065+.16*seed);
  y-=lobe*(.38+.26*cos(2.*a));
  r+=lobe*.19*cos(2.*a);
  y+=.01*sin(a*2.+ph*.25)*sin(t);
 }else{
  float curl=hem*(c-pulse(ph-1.44));
  r*=(1.-.32*c*v*v-.095*curl)*(1.+.031*hem*fold*shape.w+.017*sin(3.*a+ph*.25));
  y=y*(.71+.19*seed+.27*c)-shape.y*hem*(.094*fold+.33*c+.15*curl)*shape.w;
  r*=1.+.04*sin(4.*a+seed*7.)*v;
 }
 // The two surfaces share a margin. The apex has the thickest gel.
 if(inside>.5){
  if(sort>1.5){r*=.46+.12*cos(a*2.);y*=.8;}
  else{r*=.91+.09*hem;y-=shape.y*.39*(1.-hem)*cos(t*.76);}
 }
 return vec3(r*cos(a),y,r*sin(a));
}
vec3 drift(vec3 p,float d){
 float t=T*.69+seed*46.-d*3.;
 p.xz+=d*vec2(.12*sin(t)+.08*sin(t*1.23+d*4.),.14*cos(t*.87));
 return C+M*p*S;
}
vec3 filament(float i,float s){
 float a=(i+.26*h(i))/limbs.y*6.283185;
 float l=limbs.w*(.6+.55*h(i+3.))*(sort>1.5?.65:.48),d=s*l;
 vec3 p=tissue(sort>1.5?.63:.996,a);
 // The rim entrains the tentacles. The tips catch up later.
 if(sort<1.5){
  float carried=pulse(ph-.83-s*1.4)-pulse(ph-.83);
  p.xz*=1.-.22*s-.18*carried;
  p.y-=.17*carried*d;
 }
 p.xz+=d*.13*vec2(sin(a*5.+.4*ph-s*4.),cos(a*3.+s*4.+.41*ph));
 p.y-=d;
 return drift(p,d);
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
  vec3 b=tissue(v,a);
  float t=clamp(v,.01,.99);
  vec3 dx=tissue(t+.009,a)-tissue(t-.009,a),dz=tissue(t,a+.016)-tissue(t,a-.016);
  n=M*normalize(cross(dz,dx));uv=vec2(v,a);w=drift(b,0.);
  gl_Position=project(w);
 }else if(part<1.5){
  float j=mod(i,4.),a=j*1.570796+seed*6.+u*(1.2+.47*h(j));
  float d=u*limbs.z*(.69+.37*h(j+5.)+.21*seed),beat=ph*.54-d*6.+j*1.6;
  vec3 e=vec3(cos(a),0.,sin(a)),b=vec3(-e.z,0.,e.x);
  float pleat=sin(34.*u+side*1.46+beat),span=(.048+.028*sin(u*3.14))*(1.-.65*u*u);
  vec3 p=e*(.044+.043*u)+vec3(.066*u*sin(beat),shape.y*.27-d,.051*u*cos(beat));
  if(i>3.5){span*=.5;p+=b*.016;}
  p+=side*span*(b+e*pleat*.54);
  p.y+=.011*pleat;
  n=M*normalize(e-.55*b*pleat);uv=vec2(u,side);w=drift(p,d);gl_Position=project(w);
 }else{
  w=filament(i,u);vec4 a=project(w),b=project(filament(i,u+.02));
  vec2 d=b.xy/max(.1,b.w)-a.xy/max(.1,a.w);
  d=length(d)>.00001?normalize(d):vec2(0.,1.);
  float width=.0045*S*(1.-.69*u)*F/max(.2,a.w),r=max(width,fine);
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
   color=key*mix(tissue,core,gut*.69)+refractLight*row*paddles*.47+.27*shine+.10*canal;
   alpha=.047+edge*.245+row*paddles*.38+.22*gut+.13*canal;
  }else{
   float rim=smoothstep(.80,.99,v);
   float tributary=smoothstep(.40,.83,v)*(.14+.13*sin(v*8.+seed));
   float branches=.057*sin(13.*v+4.*a+seed*5.)*smoothstep(.41,.92,v);
   float rib=abs(fract(a*2.54648+branches+.5)-.5);
   float canal=exp(-180.*rib*rib)+.62*exp(-240.*pow(abs(rib-tributary),2.));
   canal*=smoothstep(.21,.61,v)*fineDetail;
   // Four open horseshoes in the gastric pockets, viewed through the cap.
   float angle=(fract(a*.63662+seed)-.5)*1.570796;
   vec2 p=v*vec2(cos(angle),sin(angle))-vec2(.335,0.);
   float h=length(p*vec2(1.1,1.))-.128;
   float gonad=exp(-330.*h*h)*smoothstep(-.135,-.04,p.x)*inside*(1.-step(.5,sort));
   float milk=.48*exp(-8.*v*v)+.27*rim+.18*canal;
   color=mix(tissue,vec3(1.,.95,.83),milk)*key*(.78+.30*crown+.14*edge);
   color=mix(color,vec3(.94,.55,.38),.72*gonad)+.22*shine;
   alpha=.103+.247*edge+.21*milk+.44*gonad+.084*rim+.14*canal+.16*shine;
   alpha*=1.-inside*.36;
  }
 }else if(part<1.5){
  float fringe=smoothstep(.38,.98,abs(a)),fold=.5+.5*sin(v*34.+a*1.46+ph*.32);
  color=mix(tissue,pearl,.4)*key*(.86+.36*fringe+.20*fold);
  alpha=(.31+.20*fold+.10*fringe)*(1.-smoothstep(.64,1.,v));
 }else{
  color=tissue*key*1.16;alpha=.40*thin*(1.-v*v);
 }
 color+=vec3(.30,.19,.11)*max(0.,on-.65);
 alpha=clamp(alpha*fade,0.,.88);
 o=vec4(color*alpha,alpha);
}`,
];
