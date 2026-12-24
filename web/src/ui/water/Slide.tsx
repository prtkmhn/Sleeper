import { useId, useRef, type ReactNode } from 'react';

const WIDE = 300, MID = 20;
/** Waves up to the light, and flat water after it: the more there is, the higher they go. */
function waves(k: number): string {
  let d = '';
  for (let x = 0; x <= k * WIDE; x += 3) {
    const a = Math.min(1, x / 40, (k * WIDE - x) / 26) * (.8 + 9.5 * k);
    d += (d ? 'L' : 'M') + x + ' ' + (MID - a * Math.sin(x * .125 - k * 26)).toFixed(2);
  }
  return d || `M0 ${MID}`;
}

/** A line of water you push a light along. The range input under it speaks for the keyboard and for screen readers. */
export function Slide({ label, name, big, ends, percent, min = 0, max = 1, step = .01, value, onChange }: {
  label?: string; name?: string; big?: ReactNode; percent?: boolean; ends?: [string, string]; min?: number; max?: number; step?: number; value: number; onChange(v: number): void;
}) {
  const id = useId(), line = useRef<HTMLDivElement>(null), thumb = useRef<{ x: number; from: number; moved: boolean; mouse: boolean }>();
  const k = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const set = (f: number) => {
    const v = +(min + Math.round(Math.max(0, Math.min(1, f)) * (max - min) / step) * step).toFixed(4);
    if (v !== value) onChange(v);
  };
  const jump = (x: number) => { const r = line.current!.getBoundingClientRect(); set((x - r.left) / r.width); };
  return <div className={big ? 'slide big-slide' : 'slide'}>
    {big && <span className="big-sign" aria-hidden="true">{big}</span>}
    {ends && <span className="slide-ends" aria-hidden="true"><em>{ends[0]}</em><em>{ends[1]}</em></span>}
    {percent && <span className="mix-value" aria-hidden="true">{Math.round(value * 100)}%</span>}
    {label && <span className="slide-name" id={id}>{label.split(' · ').map((part, i) => i ? <small key={i}> {part}</small> : part)}</span>}
    <div ref={line} className="slide-line"
      onPointerDown={(e) => {
        const mouse = e.pointerType === 'mouse';
        e.currentTarget.setPointerCapture(e.pointerId);
        thumb.current = { x: e.clientX, from: k, moved: false, mouse };
        if (mouse) jump(e.clientX);
      }}
      onPointerMove={(e) => {
        const t = thumb.current;
        if (!t) return;
        if (t.mouse) { jump(e.clientX); return; }
        t.moved ||= Math.abs(e.clientX - t.x) > 6;
        if (t.moved) set(t.from + 1.2 * (e.clientX - t.x) / e.currentTarget.clientWidth);
      }}
      onPointerUp={(e) => { if (thumb.current && !thumb.current.moved) jump(e.clientX); thumb.current = undefined; }}
      onPointerCancel={() => { thumb.current = undefined; }}>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={percent ? Math.round(value * 100) + '%' : undefined} aria-label={name} aria-labelledby={name ? undefined : id}
        onChange={(e) => onChange(+e.target.value)} />
      <svg viewBox={`0 0 ${WIDE} ${MID * 2}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={`M${k * WIDE} ${MID}H${WIDE}`} className="flat" /><path d={waves(k)} />
      </svg>
      <b style={{ left: k * 100 + '%' }} />
    </div>
  </div>;
}
