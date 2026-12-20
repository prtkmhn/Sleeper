import { describe, expect, it } from 'vitest';
import { roleOf, voiceIn } from '../src/core/voices';

describe('animals as voices', () => {
  it('gives each kind of animal its part', () => {
    expect(roleOf({ length: 25, swim: 'vertical', speed: 2 }, true, false)).toBe('bells');
    expect(roleOf({ length: 25, swim: 'vertical', speed: 2 }, false, false)).toBe('bass');
    expect(roleOf({ length: 4, swim: 'wing', speed: 1.3 }, false, false)).toBe('pad');
    expect(roleOf({ length: 2.6, swim: 'vertical', speed: 3.2 }, false, false)).toBe('pulse');
    expect(roleOf({ length: 0.3, swim: 'lateral', speed: 1.6 }, false, true)).toBe('arp');
  });
  it('falls back to a part the soundscape plays', () => {
    expect(voiceIn('pulse', { pulse: 0.2 })).toBe('pulse');
    expect(voiceIn('pulse', { pulse: 0, arp: 0, bells: 0.3 })).toBe('bells');
    expect(voiceIn('arp', { arp: 0, pulse: 0.1 })).toBe('pulse');
    expect(voiceIn('bass', {})).toBe('bass');
  });
});
