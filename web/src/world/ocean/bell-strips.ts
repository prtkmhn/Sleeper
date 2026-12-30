/** WebGL2 primitive restart connects separate strips in one submission.
 * High bits select the tissue, the next seven select the filament or row
 * and the low seven the vertex on it. 0xffff is reserved for restart. */
export function bellStrips(threads: number, arms: boolean, near: boolean) {
  const bands = near ? 14 : 8, round = near ? 48 : 24;
  const fringe = near ? 20 : 10, folds = near ? 54 : 24;
  const indices: number[] = [];
  function strips(part: number, rows: number, steps: number) {
    for (let i = 0; i < rows; i++) {
      if (indices.length) indices.push(0xffff);
      for (let k = 0; k < 2*(steps+1); k++) indices.push((part<<14) | (i<<7) | k);
    }
  }
  strips(2, threads, fringe);
  // From the arms to the outer skin: what is dense enough to stand sharp before the water behind it.
  const from = indices.length;
  // An arm is two strips, one from its rib to each of its lips.
  if (arms) strips(1, 8, folds);
  strips(0, bands*2, round);
  const solid = [from, indices.length - from - bands*(2*(round+1)+1)];
  return { indices: new Uint16Array(indices), grid: [bands, round], segments: [fringe, folds], solid };
}
