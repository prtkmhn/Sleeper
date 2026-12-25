// What the reef, the kelp forest and the deep have in common: water over you, light falling through it.
import { GLASS } from '../realm';

/** A net of light, as the waves throw it. Repeats with N. */
export const NET = `float net(vec2 q){vec2 a=q*.11+vec2(T*.0060,T*.0043),b=q*.13-vec2(T*.0052,-T*.0061);float m=nb(a).b,n=nb(b+.37).b,l=1.-abs(m+n-1.)*5.;return pow(clamp(l,0.,1.),2.);}`;
/** Open water: haze ahead, the bright skin of the sea above, the light behind it and its beams. `beams` 0..1, `skin` 0..1. */
export const waterSky = (beams: number, skin: number, more = '') => `${GLASS}${NET}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=r.y,d=max(dot(r,sun),0.),up=smoothstep(0.,.62,max(y,0.));vec3 c=mix(hor,top,up);c=mix(c,shade,smoothstep(-.05,-.7,y)*.7);
 if(y>.03){float t=6./y;vec2 w=cam.xz+r.xz*t+vec2(0.,-go*.6);float m=nb(w*.03+vec2(T*.004,0)).b*.6+nb(w*.085-vec2(T*.007,T*.003)).r*.5,far=exp(-t*.045);c+=(lit*smoothstep(.42,.78,m)*.55+sunc*net(w*.55)*.8)*far*${skin.toFixed(2)};}
 c+=sunc*(pow(d,6.)*.22+pow(d,50.)*.35+pow(d,420.)*.55);
 vec3 s=V*sun;vec2 at=s.xy/max(.01,-s.z)*F+vec2(0.,.55),q=p-at;float a=atan(q.x,-q.y),b=nb(vec2(a*.55+T*.0025,.31+T*.0012)).b*.65+nb(vec2(a*1.45-T*.003,.72)).r*.5;
 c+=mix(sunc,lit,.5)*smoothstep(.50,.92,b)*exp(-length(q)*.95)*smoothstep(1.5,.2,abs(a))*${beams.toFixed(2)};
 ${more}
 // Far away everything drowns in the same haze as the ground, so there is no line where they meet.
 vec3 haze=hor+(sunc*.30+lit*.10)*pow(d,7.)*(1.-night*.4);c=mix(haze,c,smoothstep(-.06,.42,y+.05*nb(vec2(atan(r.x,-r.z)*.5,.4)).b));
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.92)*.9);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/150.,1);}`;
/** The light on a skin under water, and the water between it and you. `thick`: how fast it fades. */
export const waterAir = (thick: number, dapple: number) => `${NET}
vec3 day(vec3 w,vec3 g,float ao){float up=.5+.5*g.y,df=max(0.,dot(g,normalize(sun+vec3(0.,.9,0.))));return (mix(shade,hor,.55)*(.55+.55*up)+top*.55*up*up+mix(sunc,lit,.5)*df*(.62+net((w.xz+vec2(0.,-go*.0))*1.5)*${dapple.toFixed(2)}))*mix(.5,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){float t=length(w-cam);return vec4(mix(c,hor,1.-exp(-max(0.,t-4.2)*${thick.toFixed(3)})),1.)*A;}`;
/** Specks that drift past: plankton, sand, snow. Draw POINTS. */
export const SPECKS: [string, string] = [
  `uniform vec3 cam;uniform mat3 V;uniform float F,asp,go,T,px,size,fall;out float v;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_VertexID);vec3 c=vec3(h(i)*9.-4.5,h(i+.4)*7.-2.6,0.);c.y=mod(c.y+2.6-T*fall*(.5+h(i+3.)),7.)-2.6;c.x+=.25*sin(T*.3+i);c.z=mod(h(i+.7)*20.+go,20.)-15.;
 vec3 e=V*(c-cam);v=smoothstep(.4,1.4,-e.z)*(1.-smoothstep(9.,19.,-e.z))*(.35+.65*h(i+5.));gl_Position=vec4(e.x*F/asp,e.y*F,-e.z*1.002-.2002,-e.z);gl_PointSize=clamp(px*size*(.5+h(i+9.))/-e.z,1.,px*.03);}`,
  `in float v;out vec4 o;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(c*v*max(0.,1.-d)*max(0.,1.-d),0);}`,
];
