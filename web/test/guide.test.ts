import { describe, expect, it } from 'vitest';
import { CLOSE_STEPS, MORE_STEPS, STEPS } from '../src/ui/GardenControls';
import { closeStroke, flickUp, slash, thumbSwipe, type Sample } from '../src/ui/gestures';
import { BUTTONS, CLOSE, inHand, isNew, isPoint, SEA, stroke, TOOL_ABOUT, tour, type Move } from '../src/ui/guide/lessons';
import { TOOL_NAMES } from '../src/ui/Tools';

/** What the sea receives from someone who copies the hand exactly, at 60 frames a second. */
function copied(move: Move, a = { x: 195, y: 360 }, b = { x: 195, y: 210 }): Sample[] {
  const path: Sample[] = [];
  for (let t = 0; t < 2600; t += 16) {
    const s = stroke(move, t / 2600, a, b, 390);
    if (s.down) path.push({ ...s.tips[0], t });
  }
  return path;
}

describe('the guide', () => {
  it('has a lesson for every gesture the app knows', () => {
    const taught = [...SEA, ...CLOSE].map((l) => l.id);
    for (const s of [...STEPS, ...MORE_STEPS, ...CLOSE_STEPS]) expect(taught, s.id).toContain(s.id);
  });
  it('explains every tool and every button in the dock', () => {
    expect(Object.keys(TOOL_ABOUT).sort()).toEqual(Object.keys(TOOL_NAMES).sort());
    for (const name of ['big', 'Sounds', 'Timer', 'Mix', 'Tools']) expect(BUTTONS.some((b) => b.at.includes(name)), name).toBe(true);
  });
  it('shows strokes the sea really reads as that gesture', () => {
    expect(thumbSwipe(copied('swipe', { x: 296, y: 380 }, { x: 101, y: 380 }))).toBe(true);
    expect(flickUp(copied('flick'))).toBe(true);
    expect(slash(copied('down', { x: 195, y: 250 }, { x: 195, y: 460 }))).toBe(true);
    expect(closeStroke(copied('circle'), false, true)).toBe('choir');
    expect(closeStroke(copied('draw'), false, true)).toBe('tune');
    expect(closeStroke(copied('drag', undefined, { x: 101, y: 250 }), false, true)).toBe('lead');
    expect(closeStroke(copied('tap'), false, true)).toBe('feature');
  });
  it('never teaches a mouse what only fingers can do', () => {
    expect(CLOSE.every((l) => inHand(l, false) === undefined)).toBe(true);
    expect(SEA.flatMap((l) => inHand(l, false) ?? []).some((l) => /finger|tap an/i.test(l.title))).toBe(false);
    expect(tour(false)).toHaveLength(8);
    expect(tour(true).filter(isPoint)).toHaveLength(4);
  });
  it('comes to new people only', () => {
    const s = { onboarded: true, guided: false, tried: [] as string[] };
    expect(isNew(s)).toBe(true);
    expect(isNew({ ...s, onboarded: false })).toBe(false);
    expect(isNew({ ...s, guided: true })).toBe(false);
    expect(isNew({ ...s, tried: ['tap'] })).toBe(true);
    expect(isNew({ ...s, tried: ['tap', 'swipe'] })).toBe(false);
  });
});
