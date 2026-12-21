import { expect, it } from 'vitest';
import { modes } from './waves';

it('closes every wave at both tile boundaries', () => {
  for(const [x,y] of modes) {
    const value=(s:number,t:number)=>Math.sin(2*Math.PI*(s*x+t*y)+.57);
    expect(value(.27,.65)).toBeCloseTo(value(1.27,.65),10);
    expect(value(.27,.65)).toBeCloseTo(value(.27,1.65),10);
  }
});
