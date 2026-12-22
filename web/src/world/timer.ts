import type { GL } from './gl';

type Pass = 'shadow' | 'sky' | 'scenery' | 'creatures' | 'fx' | 'shore' | 'shafts' | 'post';

// Recycle completed queries without blocking on GPU work.
export function gpuTimer(gl: GL) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return;
  const ms: Partial<Record<Pass, number>> = {};
  const slots = Array.from({length: 48}, () => ({
    q: gl.createQuery()!, pass: 'sky' as Pass, pending: false, valid: true
  }));
  let cursor = 0, active = false;
  function end() {
    if (!active) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    cursor = (cursor + 1) % slots.length;
    active = false;
  }
  return {
    ms, end,
    begin(pass: Pass) {
      end();
      const slot = slots[cursor];
      if (slot.pending) {
        if (!gl.getQueryParameter(slot.q, gl.QUERY_RESULT_AVAILABLE)) return;
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          for (const item of slots) item.valid = false;
          for (const key of Object.keys(ms) as Pass[]) delete ms[key];
        }
        if (slot.valid) ms[slot.pass] = gl.getQueryParameter(slot.q, gl.QUERY_RESULT) / 1e6;
      }
      slot.pass = pass;
      slot.pending = slot.valid = active = true;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, slot.q);
    },
    destroy() { end(); for (const slot of slots) gl.deleteQuery(slot.q); }
  };
}
