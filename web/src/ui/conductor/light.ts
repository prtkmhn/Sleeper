import type { Ensemble } from './players';
import type { Sample } from '../gestures';
import { CELL, cellOf, toCell } from '../../core/voices';
import { spotOf, type Rows } from '../../world/parts/places';

export type Aim = { x:number; y:number; rows:Rows; free:boolean };
const SAYS={left:'leads',centre:'plays along',right:'answers'};
/** One soft light, drawn once and stamped wherever it is needed. */
function glow(){
  const c=document.createElement('canvas'), g=c.getContext('2d');
  c.width=c.height=96;
  if(!g?.createRadialGradient)return c;
  const r=g.createRadialGradient(48,48,0,48,48,48);
  r.addColorStop(0,'#fff6deff');r.addColorStop(.12,'#ffe6b0dd');r.addColorStop(.35,'#bff3f055');r.addColorStop(1,'#bff3f000');
  g.fillStyle=r;g.fillRect(0,0,96,96);
  return c;
}

type Light = { kind:'accent'|'volume'|'tempo'|'swell'|'solo'|'cue'|'mute'; x:number; y:number; value:number; t:number };
export function feedback(canvas:HTMLCanvasElement, world:Ensemble|null) {
  const ctx=canvas.getContext('2d')!;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let fx: Light|undefined, dirty=false;
  // The nine lights: how lit they all are, how near each one is to the hand, and since when the hand has been at this one.
  let lit=0, litAt=0, lamp:HTMLCanvasElement|undefined, here='', hereAt=0, last:Aim|undefined;
  const swell=new Float32Array(9);
  function places(t:number,w:number,h:number,aim?:Aim){
    const dt=Math.min(.05,Math.max(0,(t-litAt)/1000)); litAt=t;
    lit+=((aim?1:0)-lit)*(1-Math.exp(-dt*(aim?5:3)));
    if(aim)last=aim;
    if(!last)return false;
    if(!aim && lit<.02){lit=0;last=undefined;here='';return false;}
    lamp??=glow();
    const a=last, to=toCell(a.x,a.y), key=a.free?'free':to.pan+','+to.pitch;
    if(key!==here){here=key;hereAt=t;}
    for(let n=0;n<9;n++){
      const pan=(n%3-1)*CELL, pitch=(1-Math.floor(n/3))*CELL, near=!a.free && pan===to.pan && pitch===to.pitch;
      swell[n]+=((near?1:0)-swell[n])*(1-Math.exp(-dt*8));
      const p=spotOf(pan,pitch,a.rows), bob=reduced.matches?0:Math.sin(t*.0011+n*1.9)*2.5;
      const x=(1+p.x)*w/2, y=(1-p.y)*h/2+bob, r=24+26*swell[n];
      ctx.globalAlpha=lit*(.72+.28*swell[n])*(a.free?.4:1);
      ctx.drawImage(lamp,x-r,y-r,2*r,2*r);
      // A thin skin round each light, so it reads as a bubble on bright water too.
      ctx.globalAlpha*=.6; ctx.lineWidth=1.1; ctx.shadowBlur=0;
      ctx.beginPath(); ctx.arc(x,y,9+13*swell[n],0,Math.PI*2); ctx.stroke();
    }
    // The open sides: past them it swims free.
    const out=Math.max(0,Math.min(1,(Math.abs(a.x)-.8)/.2));
    const cell=cellOf({pan:to.pan,pitch:to.pitch})!;
    const since=(t-hereAt)/1000, said=a.free?'swims free':cell.row+' · '+SAYS[cell.column];
    const q=spotOf(to.pan,to.pitch,a.rows), at=a.free?{x:Math.sign(a.x)*.6,y:a.y*.4}:q;
    ctx.globalAlpha=lit*Math.min(1,since*6)*(a.free?1:Math.max(0,Math.min(1,(2.2-since)*1.6)))*(aim?1:0);
    if(ctx.globalAlpha>.01){
      ctx.font='17px Optima, Candara, "Gill Sans", sans-serif'; ctx.textAlign='center';
      ctx.fillStyle='#fff6de'; ctx.shadowColor='#001832'; ctx.shadowBlur=8;
      const x=Math.max(70,Math.min(w-70,(1+at.x)*w/2)), y=(1-at.y)*h/2+46;
      ctx.lineWidth=3;ctx.strokeStyle='#00183277';
      ctx.strokeText(said,x,y);ctx.fillText(said,x,y);
    }
    if(out>0 && aim){
      const side=a.x>0?w:0;
      ctx.globalAlpha=lit*out*.6;
      ctx.drawImage(lamp,side-34,-h*.05,68,h*1.1);
    }
    return true;
  }
  return {
    get reduced() { return reduced.matches; },
    clear() {
      fx=undefined; last=undefined; lit=0;
      ctx.clearRect(0,0,canvas.width,canvas.height);
    },
    flash(kind:Light['kind'],value=0,x=0,y=0) {
      if(kind==='accent'||kind==='cue'||kind==='solo') navigator.vibrate?.(kind==='solo'?25:10);
      fx={kind,value,x,y,t:performance.now()};
    },
    draw(t:number, path:Sample[], gathered:readonly number[]=[], selected?:{i:number;aim?:Aim}) {
      const trail=!reduced.matches && path.length>1;
      if(!fx && !trail && !dirty && !selected && !last) { litAt=t; return; }
      const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio);
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
        canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
      }
      ctx.setTransform(d,0,0,d,0,0);
      ctx.clearRect(0,0,w,h);
      dirty=!!fx||trail||!!selected;
      ctx.save();
      dirty=places(t,w,h,selected?.aim)||dirty;
      ctx.globalAlpha=1;
      ctx.lineWidth=1.8; ctx.lineCap='round'; ctx.strokeStyle='#eaf6f2';
      ctx.fillStyle='#fff6de'; ctx.shadowColor='#bff3f0'; ctx.shadowBlur=7;
      if(trail) {
        if(gathered.length) {
          // A ribbon of light behind the hand, and a soft rein to each group it leads.
          const recent=path.filter(p=>path[path.length-1].t-p.t<700), end=path[path.length-1];
          for(let i=1;i<recent.length;i++) {
            const k=i/recent.length;
            ctx.globalAlpha=k*k*.75; ctx.lineWidth=1+7*k;
            ctx.beginPath(); ctx.moveTo(recent[i-1].x,recent[i-1].y); ctx.lineTo(recent[i].x,recent[i].y); ctx.stroke();
          }
          ctx.lineWidth=1.4;
          for(const i of gathered) {
            const g=world?.groupScreen?.(i);
            if(!g) continue;
            const x=(1+g.x)*w/2, y=(1-g.y)*h/2, sag=.22*Math.hypot(x-end.x,y-end.y)*Math.sin(t*.0016+i);
            ctx.globalAlpha=.42;
            ctx.beginPath(); ctx.moveTo(end.x,end.y); ctx.quadraticCurveTo((x+end.x)/2+sag,(y+end.y)/2-sag,x,y); ctx.stroke();
          }
          ctx.globalAlpha=.9; ctx.lineWidth=2;
          ctx.beginPath(); ctx.arc(end.x,end.y,13+2.5*Math.sin(t*.004),0,Math.PI*2); ctx.stroke();
          ctx.globalAlpha=1;
        } else {
          // A thread of light drawn through the water, the same light as the line below, gone again at its tail.
          const from=Math.max(1,path.length-60), end=path[path.length-1];
          ctx.strokeStyle='#ffe6b0'; ctx.shadowColor='#ffd98a'; ctx.shadowBlur=12;
          for(let i=from;i<path.length;i++) {
            const k=(i-from+1)/(path.length-from), a=path[i-1], b=path[i], c=path[Math.max(0,i-2)];
            ctx.globalAlpha=k**1.5*.95; ctx.lineWidth=.6+2.6*k;
            ctx.beginPath(); ctx.moveTo((c.x+a.x)/2,(c.y+a.y)/2); ctx.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2); ctx.stroke();
          }
          ctx.globalAlpha=1; ctx.beginPath(); ctx.arc(end.x,end.y,4.2,0,Math.PI*2); ctx.fill();
        }
      }
      const f=fx;
      if(f) {
        const age=Math.max(0,(t-f.t)/1300);
        const k=reduced.matches ? .25 : age;
        ctx.globalAlpha=Math.max(0,Math.min(1,(1-age)*2));
        const label=(s:string,x:number,y:number)=>{
          ctx.font='20px Optima, Candara, "Gill Sans", sans-serif'; ctx.textAlign='center';
          ctx.shadowColor='#001832';ctx.lineWidth=4;ctx.strokeStyle='#001832aa';
          ctx.strokeText(s,x,y);ctx.fillText(s,x,y);
        };
        if(f.kind==='volume') {
          const y=(1-f.value)*(h-64)+32;
          ctx.beginPath();
          for(let x=0;x<=w+6;x+=6) ctx.lineTo(x,y+4*Math.sin(x*.04-k*7));
          ctx.stroke();
          label(Math.round(f.value*100)+'%',w/2,y-12);
        } else if(f.kind==='tempo') label(f.value+' BPM',w/2,h*.72);
        else {
          const note=f.kind==='accent';
          const p=note?f:world?.groupScreen?.(f.x);
          if(p) {
            const x=(1+p.x)*w/2,y=(1-p.y)*h/2;
            const bright=ctx.globalAlpha;
            if(f.kind==='swell') {
              // A ring of light round the animal: the more of it is closed, the louder that animal plays.
              const half=Math.PI*Math.max(.04,Math.min(1,(1+f.value)/2));
              ctx.globalAlpha=bright*.3; ctx.beginPath(); ctx.arc(x,y,46,0,Math.PI*2); ctx.stroke();
              ctx.globalAlpha=bright; ctx.lineWidth=3.4; ctx.strokeStyle='#ffe6b0';
              ctx.beginPath(); ctx.arc(x,y,46,Math.PI/2-half,Math.PI/2+half); ctx.stroke();
            } else for(let i=0;i<2;i++) {
              // Shells of light through the water, one after the other, the second thinner than the first.
              const own=Math.max(0,Math.min(1,(k*1.45-i*.17)/.95)), r=9+(note?52:74-i*10)*(1-(1-own)**2);
              if(!own&&k) continue;
              ctx.globalAlpha=(1-own)**1.4*(1-i*.35); ctx.lineWidth=2.2*(1-own)+.4;
              ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.stroke();
            }
          }
        }
        if(age>=1) fx=undefined;
      }
      ctx.restore();
    }
  };
}
