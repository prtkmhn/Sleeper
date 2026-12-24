import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { STAGE_IDS, STAGES } from '../src/core/stage';
import { SoundPicker } from '../src/ui/picker/SoundPicker';

vi.mock('../src/state/session', () => ({ useSession: () => ({ modeId: 'sleep' }), autoPick: () => ({ mode: 'relax', why: 'Evening' }) }));
vi.mock('../src/ui/Sheet', () => ({
  More: ({ children }: { children: ReactNode }) => createElement('button', null, children),
  Sheet: ({ children }: { children: ReactNode }) => createElement('div', null, children),
}));

it('renders each stage as a native button with a visible name, description, tempo and current state', () => {
  const html = renderToStaticMarkup(createElement(SoundPicker, {
    onClose: vi.fn(), onChoose: vi.fn(), onAuto: vi.fn(), onAsk: vi.fn(), onNavigate: vi.fn(),
  }));
  const tiles = html.match(/<button type="button" class="sound-tile".*?<\/button>/g) ?? [];
  expect(tiles).toHaveLength(16);
  for (const id of STAGE_IDS) {
    const tile = tiles.find((markup) => markup.includes(`aria-labelledby="sound-${id}"`));
    expect(tile).toBeDefined();
    expect(tile).toContain(`aria-describedby="sound-${id}-line sound-${id}-tempo"`);
    expect(tile).toContain(`aria-pressed="${id === 'sleep'}"`);
    expect(tile).toContain(`>${STAGES[id].name}</span>`);
    expect(tile).toContain(STAGES[id].line);
    expect(tile).toContain(`--stage-accent:${STAGES[id].look.palette[3]}`);
  }
  expect(html).toContain('Evening · Relax');
  expect(html).toContain('for="sound-mood">Describe a mood');
});
