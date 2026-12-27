// The worker owns the cache. A blocked store must never delay first sight.
import { formOf } from './forms';
import { castKey, recall, remember } from './model-cache';
import { type Fit, sculpt } from './sculpt';

self.onmessage = async (e: MessageEvent<{ job: number; id: string; details: number[]; fit?: Fit }>) => {
  const { job, id, details, fit } = e.data;
  const key = castKey(id, details, fit);
  let missed = false;
  const saved = await Promise.race([recall(key,details.length), new Promise<undefined>(resolve =>
    setTimeout(() => { missed = true; resolve(undefined); }, 55))]);
  const form = saved ? undefined : formOf(id);
  const casts = saved ?? (form ? details.map(d => sculpt(form, d, fit)) : []);
  if (!saved && !missed) await remember(key,casts);
  (self as unknown as Worker).postMessage({ job, casts, saved: !!saved }, casts.flatMap(c =>
    [c.pos.buffer,c.nrm.buffer,c.uv.buffer,c.skin.buffer,c.idx.buffer,c.fin.buffer,c.ao.buffer]));
};
