// The ocean's own pages, by name. One that is not here yet opens as it does on the ride, so nothing is ever missing.
import type { ComponentType } from 'react';
import type { PageId } from '../ride/kit';
import { Alarm } from './time/Alarm';
import { Focus } from './time/Focus';
import { Guided } from './time/Guided';
import { Time } from './time/Time';

export const OCEAN_PAGES: Partial<Record<PageId, ComponentType>> = {
  // ---- time, calm and the gear
  time: Time, timer: Time, alarm: Alarm, focus: Focus, guided: Guided,
};
/** How soft the sea gets behind a page, 0..1. The sea is what you look at, so it is hardly touched. */
export const SOFT: Partial<Record<PageId, number>> = { music: 0, sound: 0, time: 0, breathe: 0, letgo: 0, calm: .2,
  timer: 0, alarm: 0, focus: .35, guided: .6 };
