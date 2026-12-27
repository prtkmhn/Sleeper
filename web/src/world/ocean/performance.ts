/** Keep the phone's pixel budget close to the last picture. Expensive
 * changes to the render targets are spaced out even when the tier changes. */
export class Resolution {
  private next = 0;
  private slow = 0;
  private steady = 0;
  private last = 0;
  private width = 0;
  scale = 1;
  step(now: number, target: number, budget: number, locked: boolean) {
    if (!this.width || locked) this.width = target;
    const dt = now - this.last;
    this.last = now;
    if (!locked && dt > 0 && dt < 250) {
      if (dt > budget * 1.24) {
        this.slow += dt;
        this.steady = 0;
      } else {
        this.slow = Math.max(0, this.slow - dt);
        this.steady += dt;
      }
      if (now >= this.next) {
        // Feed a small amount of headroom back to the display only
        // after a long steady spell. Browsers expose no thermal sensor.
        if (this.slow > 550) {
          this.scale = Math.max(.76, this.scale - .04);
          this.slow = 0;
        } else if (this.steady > 16000) {
          this.scale = Math.min(1, this.scale + .04);
          this.steady = 0;
        }
        const wanted = Math.max(.76, target * this.scale);
        if (Math.abs(wanted - this.width) > .001) {
          this.width = Math.max(.96 * this.width, Math.min(1.04 * this.width, wanted));
          this.next = now + 1000;
        }
      }
    }
    return this.width;
  }
}

/** On displays that can run at 120 Hz, a 60 Hz ocean must draw every
 * other refresh. A moving animal or a loud mix never counts as a hand. */
export class Contact {
  private readonly down = new Set<number>();
  private until = 0;
  on = (e: PointerEvent) => { this.down.add(e.pointerId); };
  off = (e: PointerEvent) => { this.down.delete(e.pointerId); this.wake(); };
  wake = () => { this.until = performance.now() + 280; };
  reset = () => { this.down.clear(); this.until = 0; };
  active(now: number) { return this.down.size > 0 || now < this.until; }
  listen() {
    window.addEventListener('pointerdown', this.on, true);
    window.addEventListener('pointerup', this.off, true);
    window.addEventListener('pointercancel', this.off, true);
    window.addEventListener('keydown', this.wake, true);
    window.addEventListener('blur', this.reset);
  }
  free() {
    window.removeEventListener('pointerdown', this.on, true);
    window.removeEventListener('pointerup', this.off, true);
    window.removeEventListener('pointercancel', this.off, true);
    window.removeEventListener('keydown', this.wake, true);
    window.removeEventListener('blur', this.reset);
  }
}

/** Project a conservative bounding sphere first. No matrix or vector
 * temporaries, including for thousands of invisible fronds in a forest. */
export function inView(V: ArrayLike<number>, x: number, y: number, z: number, radius: number, aspect: number, focal: number) {
  const depth = -(V[2]*x + V[5]*y + V[8]*z);
  if (depth < -radius) return false;
  const side = Math.abs(V[0]*x + V[3]*y + V[6]*z);
  const up = Math.abs(V[1]*x + V[4]*y + V[7]*z);
  return side*focal <= depth*aspect + radius*Math.sqrt(aspect*aspect + focal*focal)
    && up*focal <= depth + radius*Math.sqrt(1 + focal*focal);
}

export function triangles(mode: number, count: number, instances: number) {
  // TRIANGLES, TRIANGLE_STRIP, TRIANGLE_FAN. Lines and points have no faces.
  return instances * (mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0,count - 2) : 0);
}

/** Fixed rolling history. Sorting happens at display time, once per second. */
export class History {
  private data: Float32Array;
  private scratch: Float32Array;
  count = 0;
  private pos = 0;
  constructor(length = 240) {
    this.data = new Float32Array(length);
    this.scratch = new Float32Array(length);
  }
  add(value: number) {
    this.data[this.pos] = value;
    if (++this.pos === this.data.length) this.pos = 0;
    if (this.count < this.data.length) this.count++;
  }
  reset() { this.count = this.pos = 0; }
  percentile(q: number) {
    if (!this.count) return 0;
    this.scratch.set(this.data);
    this.scratch.fill(Infinity, this.count);
    this.scratch.sort();
    return this.scratch[Math.max(0, Math.ceil(q * this.count) - 1)];
  }
}
