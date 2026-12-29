import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LullPlayer } from './player';

// A phone's sound: it can be taken away, and then a resume never answers.
class Port { onmessage: ((e: unknown) => void) | null = null; postMessage() {} }
class Node { port = new Port(); gain = param(); frequency = param(); Q = param(); type = ''; buffer: unknown; onended: unknown; onprocessorerror: unknown; connect<T>(to: T): T { return to; } disconnect() {} start() {} stop() {} }
const param = () => ({ value: 1, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
const made: Phone[] = [];
class Phone extends EventTarget {
  state = 'suspended'; sampleRate = 48000; currentTime = 0; destination = new Node(); taken = false;
  audioWorklet = { addModule: async () => {} };
  constructor() { super(); made.push(this); }
  resume() { if (this.taken) return new Promise<void>(() => {}); this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return new Node(); } createBiquadFilter() { return new Node(); } createDynamicsCompressor() { return Object.assign(new Node(), { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
  createBufferSource() { return new Node(); } createBuffer(_: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
}
beforeEach(() => {
  made.length = 0; vi.useFakeTimers();
  vi.stubGlobal('window', Object.assign(Object.create(globalThis), { AudioContext: Phone, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) }));
  vi.stubGlobal('AudioContext', Phone); vi.stubGlobal('AudioWorkletNode', Node); vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const phone = (audioSession?: { type: string }) => vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', maxTouchPoints: 5, audioSession });

it('makes no sound context on an iPhone before a touch, and makes it as music', async () => {
  const session = { type: 'auto' }; phone(session); const p = new LullPlayer();
  p.primeOcean(); expect(made).toHaveLength(0);
  const on = p.start(); expect(made).toHaveLength(1); expect(session.type).toBe('playback');
  await vi.advanceTimersByTimeAsync(100); await on; expect(p.state).toBe('running');
});

it('replaces a sound that the phone took away and does not give back', async () => {
  phone(); const p = new LullPlayer(), on = p.start(); await vi.advanceTimersByTimeAsync(100); await on; p.play();
  expect(p.lost).toBe(false);
  made[0].taken = true; made[0].state = 'interrupted'; expect(p.lost).toBe(true);
  const again = p.start(); await vi.advanceTimersByTimeAsync(1700); await again;
  expect(made).toHaveLength(2); expect(p.state).toBe('running'); expect(p.lost).toBe(false);
});
