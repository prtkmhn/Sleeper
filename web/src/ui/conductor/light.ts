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
    draw(t:number, path:Sample[], solo:number, gathered:readonly number[]=[]) {
      const trail=!reduced.matches && path.length>1;
      if(!fx && !trail && !dirty && solo<0) return;
      const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio);
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
        canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
      }
      ctx.setTransform(d,0,0,d,0,0);
      ctx.clearRect(0,0,w,h);
      dirty=!!fx||trail||solo>=0;
      ctx.save();
      ctx.lineWidth=2; ctx.lineCap='round'; ctx.strokeStyle='#8cffff';
      ctx.fillStyle='white'; ctx.shadowColor='#28dfff'; ctx.shadowBlur=9;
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
      const f:Light|undefined=solo>=0?{kind:'solo',value:1,x:solo,y:0,t}:fx;
      if(f) {
        const age=Math.max(0,(t-f.t)/1300);
        const k=reduced.matches ? .25 : age;
        ctx.globalAlpha=Math.max(0,Math.min(1,(1-age)*2));
        const label=(s:string,x:number,y:number)=>{
          ctx.font='600 15px system-ui'; ctx.textAlign='center';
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
            for(let i=0;i<3;i++) {
              const r=14+7*i+k*58;
              ctx.beginPath();ctx.ellipse(x,y,r,note?r*.44:r,0,0,Math.PI*2);ctx.stroke();
            }
            if(note) {
              ctx.font='32px Georgia'; ctx.fillText('♪',x-7,y-18-36*k);
              ctx.font='16px Georgia'; ctx.fillText('✦',x+14,y-34-36*k);
            } else if(f.kind==='swell') {
              const left=x>w-72?x-52:x+42;
              for(let i=0;i<10;i++) {
                ctx.fillStyle=i<(1+f.value)*5?'#9fffff':'#0b2b4488';
                ctx.fillRect(left,y+35-i*8,15,5);
              }
            } else if(f.kind==='solo') label('Solo',x,y-48);
          }
        }
        if(age>=1) fx=undefined;
      }
      ctx.restore();
    }
  };
}
