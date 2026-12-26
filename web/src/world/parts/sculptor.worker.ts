// Models the animals away from the picture, so a new song never makes the sea stutter.
import { formOf } from './forms';
import { type Fit, sculpt } from './sculpt';

self.onmessage = (e: MessageEvent<{ job: number; id: string; details: number[]; fit?: Fit }>) => {
  const { job, id, details, fit } = e.data, form = formOf(id);
  const casts = form ? details.map(d => sculpt(form, d, fit)) : [];
  (self as unknown as Worker).postMessage({ job, casts }, casts.flatMap(c => [c.pos.buffer, c.nrm.buffer, c.uv.buffer, c.skin.buffer, c.idx.buffer, c.fin.buffer, c.ao.buffer]));
};
