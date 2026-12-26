import type { ReactNode, Ref } from 'react';
import type { Box } from '../kit';
import './calm.css';

/** The lines under a picture: as wide as they like to be, in the middle of their room, and they scroll when there is none left. */
export function List({ box, x0 = box.x0, top, name, inner, children }: { box: Box; x0?: number; top: number; /** For words to read: a name for the whole list, so the keys can scroll it. */ name?: string; inner?: Ref<HTMLDivElement>; children: ReactNode }) {
  const width = Math.min(box.x1 - x0, 520 * Math.max(1, box.u));
  return <div ref={inner} className="calm-list" role={name && 'region'} aria-label={name} tabIndex={name ? 0 : undefined} style={{ left: x0 + (box.x1 - x0 - width) / 2, width, top, bottom: box.h - box.y1 }}>{children}</div>;
}
