import type { ReactNode } from 'react';
import type { NatureName } from '../../core/mix';

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const icon = (body: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true" {...s}>{body}</svg>;
const dot = (x: number, y: number, r = 1.1) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;

/** What each sound of nature is called, and its picture. A species name draws that animal instead. */
export const NATURE_LOOK: Record<NatureName, { name: string; line: string; icon: ReactNode | string }> = {
  waves: { name: 'Waves', line: 'Slow surf, coming and going.', icon: icon(<path d="M2 9c3.3 0 3.3 3 6.6 3s3.3-3 6.7-3 3.3 3 6.7 3M2 15c3.3 0 3.3 3 6.6 3s3.3-3 6.7-3 3.3 3 6.7 3" />) },
  rain: { name: 'Rain', line: 'Soft rain on the water above you.', icon: icon(<path d="M7 4.5 5.5 9M12.5 3 11 7.5M18 4.5 16.5 9M9 12.5 7.5 17M14.5 12 13 16.5M4.5 20.5h15" />) },
  wind: { name: 'Wind', line: 'Air over open sea.', icon: icon(<path d="M3 9h10.5a2.7 2.7 0 1 0-2.6-3.5M3 13h15a2.8 2.8 0 1 1-2.7 3.7M3 17h7" />) },
  stream: { name: 'Stream', line: 'A brook running down to the shore.', icon: icon(<path d="M8 3c-4 4 5 6 1 10s1 5-1 8M15 3c-4 4 5 6 1 10s1 5-1 8" />) },
  thunder: { name: 'Thunder', line: 'Far away. The first roll comes within a few seconds.', icon: icon(<path d="M6.5 13.5a4 4 0 0 1 .6-7.9 5 5 0 0 1 9.6.9 3.5 3.5 0 0 1 .8 6.9M12.5 11l-2.8 4.5h4L11 20.5" />) },
  fire: { name: 'Fire', line: 'A small fire on the beach.', icon: icon(<path d="M12 21c-4 0-6-2.7-6-5.8C6 11 10.5 9.5 10.5 3.5c3.5 2 7.5 6.5 7.5 11.5 0 3.3-2 6-6 6Zm0 0c-1.7 0-2.6-1.2-2.6-2.7 0-1.9 1.9-2.6 2.3-4.8 1.7 1.1 2.9 2.9 2.9 4.7 0 1.6-.9 2.8-2.6 2.8Z" />) },
  crickets: { name: 'Night', line: 'Crickets in a warm night.', icon: icon(<><path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5a7.6 7.6 0 1 0 9 9.5Z" />{dot(17, 6)}{dot(20.5, 9.5, .8)}</>) },
  birds: { name: 'Birds', line: 'Small birds in the morning.', icon: icon(<path d="M3 13c3.5 0 4.5-1 5.5-3.5A4 4 0 0 1 16 9.5l4 1-3.5 1.7C16.5 16.5 13.5 19 9.5 19 6.5 19 4 17 3 13Zm7 6v2.5M13 18.3l.8 2.5" />) },
  gulls: { name: 'Gulls', line: 'Gulls far down the shore.', icon: icon(<path d="M2.5 9.5C6 7 9 8.5 10.5 12 12 8.5 15 7 18.5 9.5M13.5 17c1.7-1.2 3.2-.5 4 1.2.8-1.7 2.3-2.4 4-1.2" />) },
  reef: { name: 'Reef', line: 'The tiny crackle of a living reef.', icon: 'clownfish' },
  whaleSong: { name: 'Whale song', line: 'A whale calling from very far.', icon: 'humpback' },
  whaleClicks: { name: 'Whale clicks', line: 'A sperm whale feeling its way in the dark.', icon: 'spermWhale' },
  deepHum: { name: 'Deep hum', line: 'The low sound of deep water.', icon: icon(<><ellipse cx="12" cy="12" rx="2.5" ry="1.6" /><ellipse cx="12" cy="12" rx="6" ry="3.9" opacity=".75" /><ellipse cx="12" cy="12" rx="9.5" ry="6.3" opacity=".45" /></>) },
  softHush: { name: 'Soft hush', line: 'Like breathing behind a wall of water.', icon: icon(<path d="M4 8c2-2 4-2 6 0s4 2 6 0 3-1.6 4-.8M4 12.5c2-2 4-2 6 0s4 2 6 0 3-1.6 4-.8M4 17c2-2 4-2 6 0s4 2 6 0 3-1.6 4-.8" opacity=".85" />) },
  vinyl: { name: 'Vinyl', line: 'The crackle of an old record.', icon: icon(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5.6" opacity=".5" />{dot(12, 12, 1.7)}</>) },
};

export const NOISE_ICON = icon(<>{[[5, 8], [9, 5], [14, 7], [19, 5.5], [7, 12.5], [12, 11], [17, 12], [5, 17], [10, 16.5], [14.5, 18.5], [19.5, 16.5]].map(([x, y], i) => dot(x, y, i % 3 ? 1.1 : 1.6))}</>);
export const PIECE_ICON = icon(<path d="M3 12h1.5M7 8v8M10.3 4.5v15M13.7 8.5v7M17 6v12M20 10.5v3" />);
export const BEAT_ICON = icon(<><circle cx="12" cy="12" r="3" fill="currentColor" /><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4" /></>);
export const KELP_ICON = icon(<path d="M12 21.5c-3-4 3-6 0-10s2-5.5 0-9M12 17c-3 .5-4.8-.6-5.5-2.8M12 13c3 .4 4.8-.7 5.5-3M11.8 9c-2.5.3-4-.8-4.6-2.6" />);
export const REEF_ICON = icon(<path d="M12 21v-7M12 17c-4 0-6-2-6-6M12 14c4 0 6-2.5 6-6.5M6 11V7.5M18 7.5V4.5M12 14V6M3.5 21h17M15.5 11.8 13.5 8" />);
export const STONES_ICON = icon(<><ellipse cx="12" cy="18" rx="7.5" ry="2.8" /><ellipse cx="12.5" cy="12.6" rx="5.2" ry="2.3" /><ellipse cx="11.8" cy="8" rx="3.2" ry="1.9" /></>);
