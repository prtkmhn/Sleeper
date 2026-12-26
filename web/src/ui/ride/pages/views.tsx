// Two small views for the rings in Settings, painted with shapes. No picture is loaded for them.
import { useId, type ReactNode } from 'react';

const View = ({ children }: { children: ReactNode }) => <svg className="view" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{children}</svg>;
/** Colours from top to bottom. */
const Fade = ({ id, stops }: { id: string; stops: [number, string][] }) => <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">{stops.map(([at, c]) => <stop key={at} offset={at} stopColor={c} />)}</linearGradient>;

/** Half above the water, half below: the city, the surface, a turtle on her way down. */
export function OldSea() {
  const id = useId();
  return <View>
    <defs><Fade id={id + 'a'} stops={[[0, '#33447f'], [.7, '#8d7fae'], [1, '#e6b9a0']]} /><Fade id={id + 'b'} stops={[[0, '#2f8fb0'], [.35, '#136088'], [1, '#062a4e']]} /></defs>
    <rect width="100" height="42" fill={`url(#${id}a)`} />
    <path d="M0 40V34h6v-5h5v7h5V26h4v9h6v-4h5v8h7V29h3l1.5-6 1.5 6h3v9h6v-6h6v5h6V28h5v9h7v-5h5v4h8v-7h6v11z" fill="#33305f" opacity=".85" />
    <path d="M0 39q12 -3.5 25 0t25 0 25 0 25 0V100H0z" fill={`url(#${id}b)`} />
    <path d="M0 39q12 -3.5 25 0t25 0 25 0 25 0" fill="none" stroke="#dff6f4" strokeWidth="1.3" />
    <path d="M22 41 10 100H34L40 41zM58 41 62 100H84L68 41z" fill="#bff0f2" opacity=".10" />
    <g transform="rotate(16 50 62)"><path d="M37 60C27 53 21 55 19 59c6-.5 12 2 17 6zM54 66c1 8-3 14-8 15 0-5 0-11 1-15z" fill="#4d7f6d" /><ellipse cx="50" cy="61" rx="17" ry="8.5" fill="#8a6b45" /><path d="M36 58q14-10 28 0M41 66l3-9 6-3 6 3 3 9" fill="none" stroke="#d8b681" strokeWidth="1" opacity=".7" /><ellipse cx="71" cy="60" rx="6" ry="4" fill="#5b8d78" /></g>
    <path d="M0 92q14-7 30-3t34-2 36 1v12H0z" fill="#041c38" />
  </View>;
}
/** Above the clouds at the end of the day, on the back of a whale. */
export function Riding() {
  const id = useId();
  return <View>
    <defs><Fade id={id + 'a'} stops={[[0, '#5f4a86'], [.42, '#d98a86'], [.66, '#ffcb93'], [1, '#8f6aa4']]} /><radialGradient id={id + 'b'}><stop offset="0" stopColor="#fff6da" /><stop offset=".34" stopColor="#ffe3a4" /><stop offset="1" stopColor="#ffcf8c" stopOpacity="0" /></radialGradient></defs>
    <rect width="100" height="100" fill={`url(#${id}a)`} />
    <circle cx="64" cy="40" r="22" fill={`url(#${id}b)`} />
    <path d="M0 52c6-7 14-6 18-1 5-7 16-6 19 1 5-4 12-3 14 2 5-7 15-7 20-1 6-6 14-6 17-1 4-3 8-3 12-1v49H0z" fill="#e9a9a4" />
    <path d="M0 64c7-6 15-5 20 0 6-5 14-5 19 1 6-6 17-6 22 0 6-5 13-5 18-1 6-4 14-4 21 0v36H0z" fill="#a878ad" />
    <path d="M46 63C41 69 38 79 38 100H62C62 79 59 69 54 63 52 60.5 48 60.5 46 63z" fill="#3a2b5e" /><path d="M39 82C31 80 22 84 15 92c9-1 17 0 23 3zM61 82c8-2 17 2 24 10-9-1-17 0-23 3z" fill="#4a3872" />
    <path d="M47.3 66.5c0-4 .8-7.5 2.7-7.5s2.7 3.5 2.7 7.5z" fill="#221639" /><circle cx="50" cy="56.8" r="2.3" fill="#221639" /><path d="M54 66V53" stroke="#221639" strokeWidth=".8" /><circle cx="54" cy="52" r="1.7" fill="#fff1bd" />
  </View>;
}
