import { energyAt, energyTrend } from '../core/sessions';
import { clock } from './format';

/** The day's energy curve with a dot for now, and whether it's rising or falling. */
export function EnergyCard({ hour, sunrise }: { hour: number; sunrise?: number }) {
  const sr = sunrise ?? 6.5;
  const W = 320;
  const H = 74;
  const pts: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const h = i / 4;
    pts.push(`${((h / 24) * W).toFixed(1)},${(H - 6 - energyAt(h, sr) * (H - 14)).toFixed(1)}`);
  }
  const e = energyAt(hour, sr);
  const x = (hour / 24) * W;
  const y = H - 6 - e * (H - 14);
  const trend = energyTrend(hour, sr);
  // next turning point: where the trend flips
  let turn = hour;
  for (let k = 1; k < 48; k++) {
    const h = (hour + k / 4) % 24;
    if (energyTrend(h, sr) !== trend && energyTrend(h, sr) !== 'steady') { turn = h; break; }
  }
  const line = trend === 'rising'
    ? `Your energy is rising until about ${clock(turn)}`
    : trend === 'falling' ? `Your energy is easing until about ${clock(turn)}` : 'Your energy is steady';
  return (
    <div className="energy">
      <div className="energy-head">
        <span className="eyebrow">Energy today</span>
        <span className={`trend ${trend}`}>{trend === 'rising' ? '↗' : trend === 'falling' ? '↘' : '→'} {trend}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="energy-svg" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="eg" x1="0" x2="1">
            <stop offset="0" stopColor="#6E7FD9" /><stop offset="0.45" stopColor="#FFD27A" /><stop offset="1" stopColor="#6E7FD9" />
          </linearGradient>
        </defs>
        <polyline points={pts.join(' ')} fill="none" stroke="url(#eg)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1={x} x2={x} y1={4} y2={H} stroke="rgba(255,255,255,.18)" strokeDasharray="2 3" />
        <circle cx={x} cy={y} r="5" fill="#fff" />
      </svg>
      <p className="energy-line">{line}</p>
    </div>
  );
}
