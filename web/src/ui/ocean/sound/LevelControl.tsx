import { useState, type CSSProperties } from 'react';

/** The percentage is travel along the slider. The engine applies each channel's own curve. */
export function LevelControl({ name, value, set, done, rest }: {
  name: string; value: number; set(v: number): void; done?(): void; rest?: number;
}) {
  const [precise, expand] = useState(false);
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const adjust = (n: number) => { set((percent + n) / 100); done?.(); };
  return <div className="level-control" style={{ '--fill': percent + '%', '--rest': rest === undefined ? undefined : rest * 100 + '%' } as CSSProperties}>
    <input type="range" role="slider" aria-label={name} min={0} max={100} step={1} value={percent}
      aria-valuetext={percent ? percent+'%' : 'Off'} onChange={e => set(e.currentTarget.valueAsNumber / 100)}
      onKeyDown={e => { if (e.key !== 'Escape') e.stopPropagation(); }} onKeyUp={e => { if (e.key.startsWith('Arrow') || ['Home','End','PageUp','PageDown'].includes(e.key)) done?.(); }} onPointerUp={done} />
    <button type="button" className="level-number" aria-expanded={precise} aria-label={`Fine-tune ${name}, ${percent}%`} onClick={() => expand(!precise)}>{percent}%</button>
    {precise && <div className="level-step">
      <button type="button" disabled={!percent} aria-label={`Lower ${name} by one percent`} onClick={() => adjust(-1)}>−</button>
      <span aria-live="polite">{percent}%</span>
      <button type="button" disabled={percent === 100} aria-label={`Raise ${name} by one percent`} onClick={() => adjust(1)}>+</button>
    </div>}
  </div>;
}
