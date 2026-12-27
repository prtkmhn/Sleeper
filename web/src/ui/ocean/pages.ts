// The ocean's own pages, by name. One that is not here yet opens as it does on the ride, so nothing is ever missing.
import type { ComponentType } from 'react';
import type { PageId } from '../ride/kit';
import { AllMusic, Loved } from './music/AllMusic';
import { Music } from './music/Music';
import { ReadyMixes } from './music/ReadyMixes';
import { Words } from './music/Words';
import { Worlds } from './music/Worlds';
import { Nature } from './sound/Nature';
import { Noise } from './sound/Noise';
import { Sliders } from './sound/Sliders';
import { Sound } from './sound/Sound';

export const OCEAN_PAGES: Partial<Record<PageId, ComponentType>> = {
  // Behind Music. The old pages of places and songs are the ocean itself here.
  music: Music, songs: Music, places: Music, all: AllMusic, loved: Loved, worlds: Worlds, words: Words,
  // Behind Sound.
  sound: Sound, mix: Sliders, nature: Nature, noise: Noise, ready: ReadyMixes,
};
/** How soft the sea gets behind a page, 0..1. The sea is what you look at, so it is hardly touched. */
export const SOFT: Partial<Record<PageId, number>> = { music: 0, songs: 0, places: 0, sound: 0, time: 0, breathe: 0, letgo: 0, calm: .2 };
