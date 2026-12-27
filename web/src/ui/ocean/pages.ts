// The ocean's own pages, by name. One that is not here yet opens as it does on the ride, so nothing is ever missing.
import type { ComponentType } from 'react';
import type { PageId } from '../ride/kit';
import { Breathe } from './calm/Breathe';
import { Calm } from './calm/Calm';
import { LetGo } from './calm/LetGo';
import { Mood } from './calm/Mood';
import { Mounts } from './calm/Mounts';
import { Body } from './gear/Body';
import { Feel } from './gear/Feel';
import { Gear } from './gear/Gear';
import { Help } from './gear/Help';
import { Night } from './gear/Night';
import { Output } from './gear/Output';
import { Settings } from './gear/Settings';
import { Week } from './gear/Week';
import { Alarm } from './time/Alarm';
import { Focus } from './time/Focus';
import { Guided } from './time/Guided';
import { Time } from './time/Time';

export const OCEAN_PAGES: Partial<Record<PageId, ComponentType>> = {
  // ---- time, calm and the gear
  time: Time, timer: Time, alarm: Alarm, focus: Focus, guided: Guided,
  calm: Calm, breathe: Breathe, letgo: LetGo, mood: Mood, mounts: Mounts,
  gear: Gear, settings: Settings, body: Body, week: Week, help: Help, output: Output, feel: Feel, night: Night,
  // morning: made by the helper "phone" in web/src/night/
};
/** How soft the sea gets behind a page, 0..1. The sea is what you look at, so it is hardly touched. */
export const SOFT: Partial<Record<PageId, number>> = { music: 0, sound: 0, time: 0, breathe: 0, letgo: 0, calm: .2,
  timer: 0, alarm: 0, focus: .35, guided: .6, mood: .25, mounts: .6, gear: .6, settings: .6, body: .6, week: .6, help: .6, output: .6, feel: .6, night: 0 };
