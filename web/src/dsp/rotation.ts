// Far ear only: fractional propagation delay, high-frequency shadow and level loss.
export class Rotation {
  private ring:Float32Array;
  private index=0;
  private pan=0;
  private step=0;
  private lp=0;
  private pole=1;
  left=0;
  right=0;
  constructor(private sr:number, private seat:number) {
    this.ring=new Float32Array(Math.ceil(sr*0.0006)+2);
  }
  aim(t:number, frames:number) {
    const angle=(t/(20+this.seat*3)+this.seat/3)*Math.PI*2;
    const p=Math.sin(angle);
    this.step=(p-this.pan)/frames;
    this.pole=1-Math.exp(-2*Math.PI*(1800+11000*(1-Math.abs(p))**2)/this.sr);
  }
  tick(x:number) {
    const b=this.ring, p=this.pan+=this.step;
    b[this.index]=x;
    let pos=this.index-Math.min(1,Math.abs(p))*0.0006*this.sr;
    if (pos<0) pos+=b.length;
    const i=pos|0;
    const delayed=b[i]+(pos-i)*(b[i+1===b.length ? 0 : i+1]-b[i]);
    if (++this.index===b.length) this.index=0;
    this.lp+=this.pole*(delayed-this.lp);
    const far=delayed+(this.lp-delayed)*Math.abs(p);
    this.left=(p>0 ? far : x)*(1-0.46*p);
    this.right=(p<0 ? far : x)*(1+0.46*p);
  }
}
