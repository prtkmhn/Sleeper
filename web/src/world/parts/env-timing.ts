import type { GL } from '../gl';

/** Side-effect-free sampling between measurements. The pass never waits for the GPU. */
export class SceneryTiming {
  private readonly ext;
  private pending: WebGLQuery | null = null;
  private frameCount = 0;
  private startedAt = 0;
  private readonly gpu: number[] = [];
  private readonly cpu: number[] = [];

  constructor(private readonly gl: GL) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  begin(): boolean {
    if (++this.frameCount % 16 !== 0) return false;
    this.startedAt = performance.now();
    const { gl, ext } = this;
    if (!ext) return false;
    if (this.pending && gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        this.gpu.push(Number(gl.getQueryParameter(this.pending, gl.QUERY_RESULT)) / 1e6);
      }
      gl.deleteQuery(this.pending);
      this.pending = null;
    }
    if (this.pending) return false;
    this.pending = gl.createQuery();
    if (!this.pending) return false;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.pending);
    return true;
  }

  end(active: boolean): void {
    if (active && this.ext) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    if (this.frameCount % 16 !== 0) return;
    this.cpu.push(performance.now() - this.startedAt);
    if (this.cpu.length > 512) this.cpu.shift();
    if (this.gpu.length > 512) this.gpu.shift();
  }

  clear(): void {
    if (this.pending) this.gl.deleteQuery(this.pending);
    this.pending = null;
    this.gpu.length = 0;
    this.cpu.length = 0;
    this.frameCount = 0;
  }

  snapshot() {
    const summary = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      if (!sorted.length) return null;
      return {
        count: sorted.length, medianMs: sorted[Math.floor(sorted.length * 0.5)],
        p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      };
    };
    return { cpu: summary(this.cpu), gpu: summary(this.gpu), gpuTimer: Boolean(this.ext) };
  }
}
