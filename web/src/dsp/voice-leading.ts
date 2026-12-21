/** Moves each voice of the last chord to the nearest note of the new chord (smallest total motion), inside [lo, hi]. */
export function voiceLead(prev: number[], chord: number[], lo: number, hi: number): number[] {
  const pcs = chord.map((c) => ((c % 12) + 12) % 12);
  if (prev.length !== pcs.length) {
    return chord.map((c) => {
      let x = c;
      while (x < lo) x += 12;
      while (x > hi) x -= 12;
      return x;
    }).sort((a, b) => a - b);
  }
  const near = (from: number, pc: number): number => {
    let x = from - ((((from - pc) % 12) + 12) % 12);
    if (from - x > 6) x += 12;
    while (x < lo) x += 12;
    while (x > hi) x -= 12;
    return x;
  };
  let best: number[] = [];
  let bestCost = Infinity;
  const perm = (used: boolean[], acc: number[]): void => {
    if (acc.length === pcs.length) {
      let cost = 0;
      const out = acc.map((pc, i) => near(prev[i], pc));
      for (let i = 0; i < out.length; i++) cost += Math.abs(out[i] - prev[i]);
      const uniq = new Set(out).size;
      cost += (out.length - uniq) * 24;
      if (cost < bestCost) {
        bestCost = cost;
        best = out;
      }
      return;
    }
    for (let i = 0; i < pcs.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      acc.push(pcs[i]);
      perm(used, acc);
      acc.pop();
      used[i] = false;
    }
  };
  perm(pcs.map(() => false), []);
  return best.slice().sort((a, b) => a - b);
}
