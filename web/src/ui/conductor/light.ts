import type { Ensemble } from './players';
import type { Sample } from '../gestures';

type Light = { kind:'accent'|'volume'|'tempo'|'swell'|'solo'|'cue'|'mute'; x:number; y:number; value:number; t:number };
export function feedback(canvas:HTMLCanvasElement, world:Ensemble|null) {
  const ctx=canvas.getContext('2d')!;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let fx: Light|undefined, dirty=false;
  return {
    get reduced() { return reduced.matches; },
    clear() {
      fx=undefined;
      ctx.clearRect(0,0,canvas.width,canvas.height);
    },
    flash(kind:Light['kind'],value=0,x=0,y=0) {
      if(kind==='accent'||kind==='cue'||kind==='solo') navigator.vibrate?.(kind==='solo'?25:10);
      fx={kind,value,x,y,t:performance.now()};
    },
    draw(t:number, path:Sample[], gathered:readonly number[]=[]) {
      const trail=!reduced.matches && path.length>1;
      if(!fx && !trail && !dirty) return;
      const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio);
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
        canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
      }
      ctx.setTransform(d,0,0,d,0,0);
      ctx.clearRect(0,0,w,h);
      dirty=!!fx||trail;
      ctx.save();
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
          ctx.beginPath();
          for(let i=Math.max(0,path.length-80);i<path.length;i++) ctx.lineTo(path[i].x,path[i].y);
          ctx.setLineDash([1,8]); ctx.stroke(); ctx.setLineDash([]);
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
            } else for(let i=0;i<3;i++) {
              // Rings on water, one after the other, each thinner than the one before.
              const own=Math.max(0,Math.min(1,(k*1.45-i*.17)/.95)), r=9+(86-i*10)*(1-(1-own)**2);
              if(!own&&k) continue;
              ctx.globalAlpha=(1-own)**1.4*(1-i*.24); ctx.lineWidth=2.4*(1-own)+.5;
              ctx.beginPath(); ctx.ellipse(x,y,r,note?r*.38:r*.8,0,0,Math.PI*2); ctx.stroke();
            }
          }
        }
        if(age>=1) fx=undefined;
      }
      ctx.restore();
    }
  };
}
