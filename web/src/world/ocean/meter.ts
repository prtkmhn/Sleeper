// Optional readout for a real phone. Loaded only with ?ocean&measure.
// No data leaves this tab. Report gaps separately from time spent working.
import type { GL } from '../ride/gl';
import { History, triangles } from './performance';

interface Timer { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

class GpuTimes {
  private ext?: Timer;
  private queries: WebGLQuery[] = [];
  private read = 0;
  private size = 0;
  private active = false;
  readonly samples = new History();
  constructor(private gl: GL) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') ?? undefined;
    if (this.ext) for (let i = 0; i < 8; i++) {
      const q = gl.createQuery();
      if (q) this.queries.push(q);
    }
  }
  begin() {
    const { gl, ext, queries } = this;
    if (!ext || !queries.length) return;
    // A loss of clock continuity invalidates all outstanding durations.
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      this.size = this.read = 0;
      this.samples.reset();
    }
    while (this.size && gl.getQueryParameter(queries[this.read], gl.QUERY_RESULT_AVAILABLE)) {
      this.samples.add(gl.getQueryParameter(queries[this.read], gl.QUERY_RESULT) / 1e6);
      this.read = (this.read + 1) % queries.length;
      this.size--;
    }
    if (this.size === queries.length) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, queries[(this.read + this.size) % queries.length]);
    this.active = true;
  }
  end() {
    if (!this.active) return;
    this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
    this.active = false;
    this.size++;
  }
  free() {
    this.end();
    for (const q of this.queries) this.gl.deleteQuery(q);
  }
}

export class OceanMeter {
  private cpu = new History();
  private gaps = new History();
  private gpu: GpuTimes;
  private label = document.createElement('output');
  private start = 0;
  private frame = 0;
  private last = 0;
  private stamp = 0;
  private firstSample = true;
  private calls = 0;
  private faces = 0;
  private frames = 0;
  private ready = false;
  private lastAim = 0;
  private peak = 0;
  private largest = 0;
  private restore: () => void;
  constructor(gl: GL) {
    this.gpu = new GpuTimes(gl);
    this.label.id = 'ocean-meter';
    this.label.setAttribute('aria-live','off');
    this.label.setAttribute('aria-label','Ocean performance');
    this.label.style.cssText = 'position:fixed;z-index:90;inset:0 0 auto;pointer-events:none;white-space:pre-wrap;background:linear-gradient(#03131ed9,#03131eaa 70%,transparent);color:#f1f8ff;padding:calc(env(safe-area-inset-top) + 9px) max(12px,env(safe-area-inset-left)) 24px;font:clamp(11px,3.3vw,14px)/1.44 ui-monospace,monospace';
    document.body.appendChild(this.label);
    // Count the four draw paths on this canvas only. No prototype patches.
    const a = gl.drawArrays, b = gl.drawElements, c = gl.drawArraysInstanced, d = gl.drawElementsInstanced;
    gl.drawArrays = (m, first, n) => { this.count(m,n,1); a.call(gl,m,first,n); };
    gl.drawElements = (m, n, type, offset) => { this.count(m,n,1); b.call(gl,m,n,type,offset); };
    gl.drawArraysInstanced = (m,first,n,k) => { this.count(m,n,k); c.call(gl,m,first,n,k); };
    gl.drawElementsInstanced = (m,n,type,offset,k) => { this.count(m,n,k); d.call(gl,m,n,type,offset,k); };
    this.restore = () => { gl.drawArrays = a; gl.drawElements = b; gl.drawArraysInstanced = c; gl.drawElementsInstanced = d; };
  }
  private count(mode: number, n: number, instances: number) {
    this.faces += triangles(mode,n,instances);
    this.calls++;
  }
  begin(now: number, aim: number, settled: boolean) {
    // Startup links and model uploads are interesting in their own right.
    // Do not mix them with a settled swim or count a long pause as work.
    if ((!this.ready && settled) || this.lastAim !== aim) {
      this.ready ||= settled;
      this.lastAim = aim;
      this.cpu.reset(); this.gaps.reset(); this.gpu.samples.reset();
      this.last = this.frames = this.stamp = this.peak = this.largest = 0;
      this.firstSample = true;
    }
    if (!this.stamp) this.stamp = now;
    if (this.last && now > this.last) this.gaps.add(now - this.last);
    this.last = now;
    this.gpu.begin();
    this.start = performance.now();
    this.calls = this.faces = 0;
  }
  end(aim: number, tier: number, pixels: number, modelBytes: number) {
    this.cpu.add(performance.now() - this.start);
    this.gpu.end();
    if (!this.firstSample) this.frames++;
    this.firstSample = false;
    this.frame++;
    this.peak = Math.max(this.peak, this.calls);
    this.largest = Math.max(this.largest, this.faces);
    const duration = this.last - this.stamp;
    if (duration < 1000) return;
    const fps = this.frames * 1000 / duration, gpu = this.gpu.samples;
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const output = this.label;
    output.textContent = [
      (this.ready ? (aim === 60 ? 'Touch' : 'Drift') : 'Loading') + '   ' + fps.toFixed(1) + ' / ' + aim + ' fps   ·   ' + pixels.toFixed(2) + '×   L' + tier,
      'CPU p95 ' + this.cpu.percentile(.95).toFixed(1) + ' ms    GPU ' + (gpu.count ? gpu.percentile(.95).toFixed(1) + ' ms' : 'unavailable'),
      'Gap p95 ' + this.gaps.percentile(.95).toFixed(1) + ' ms   ·   ' + this.cpu.count + ' samples',
      'Peak ' + this.peak + ' draws   ' + this.largest + ' triangles',
      'Models ' + (modelBytes / 1e6).toFixed(1) + ' MB   Heap ' + (heap ? (heap.usedJSHeapSize / 1e6).toFixed(1) + ' MB' : 'unavailable'),
    ].join('\n');
    output.dataset.frames = String(this.frame);
    output.dataset.draws = String(this.peak);
    output.dataset.triangles = String(this.largest);
    output.dataset.modelBytes = String(Math.round(modelBytes));
    output.dataset.cpu = this.cpu.percentile(.95).toFixed(2);
    output.dataset.fps = fps.toFixed(2);
    output.dataset.aim = String(aim);
    this.frames = this.peak = this.largest = 0;
    this.stamp = this.last;
  }
  pause() {
    this.label.hidden = true; this.firstSample = true;
    this.stamp = this.frames = this.last = this.peak = this.largest = 0;
  }
  resume() { this.label.hidden = false; }
  free() { this.restore(); this.gpu.free(); this.label.remove(); }
}
