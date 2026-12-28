// node --import tsx scripts/texture-check.ts. Same seed and duration for each comparison.
// Relative short-step energy is sensitive to harsh high-frequency hiss.
import { weighted } from './measure';
import { NoiseFader } from '../src/dsp/balance';
import { WaterTexture } from '../src/dsp/amb-textures';
console.log("Hz  source  K-weighted-dB  first-difference-relative-dB");
for (const sr of [24000, 44100, 48000]) {
  for (const color of ['white','pink','brown','blue','violet','grey','green','deep','soft','rain','stream'] as const) {
    const x = new Float32Array(sr * 5);
    if (color === 'rain' || color === 'stream') {
      const texture = new WaterTexture(color, sr, 77);
      for (let i = 0; i < x.length; i++) x[i] = texture.tick();
    } else {
      const noise = new NoiseFader(sr, 77);
      noise.choose(color);
      for (let i = 0; i < x.length; i++) { noise.tick(1); x[i] = noise.left; }
    }
    const y = weighted(x, sr);
    let power = 0, edge = 0;
    for (let i = sr; i < x.length; i++) {
      power += y[i] ** 2;
      edge += (x[i] - x[i-1]) ** 2;
    }
    console.log(sr, color, (10*Math.log10(power/(4*sr))).toFixed(2), (10*Math.log10(edge/power)).toFixed(2));
  }
}
