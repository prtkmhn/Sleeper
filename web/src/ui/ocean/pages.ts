// The ocean's own pages, by name. One that is not here yet opens as it does on the ride, so nothing is ever missing.
import type { ComponentType } from 'react';
import type { PageId } from '../ride/kit';
import { Morning } from '../../night/Morning';
import { AllMusic, Loved } from './music/AllMusic';
import { Music } from './music/Music';
import { ReadyMixes } from './music/ReadyMixes';
import { Words } from './music/Words';
import { Worlds } from './music/Worlds';
import { Atlas } from './worlds/Atlas';
import { Nature } from './sound/Nature';
import { Noise } from './sound/Noise';
import { Sliders } from './sound/Sliders';
import { Sound } from './sound/Sound';
import { Breathe } from './calm/Breathe';
import { Calm } from './calm/Calm';
import { LetGo } from './calm/LetGo';
import { Mood } from './calm/Mood';
import { Mounts } from './calm/Mounts';
import { Voice } from './calm/Voice';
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
  // Behind Music. The old pages of places and songs are the ocean itself here.
  music: Music, songs: Music, places: Music, all: AllMusic, loved: Loved, worlds: Worlds, words: Words,
  // Every world side by side.
  atlas: Atlas,
  // Behind Sound.
  sound: Sound, mix: Sliders, nature: Nature, noise: Noise, ready: ReadyMixes,
  // ---- time, calm and the gear
  time: Time, timer: Time, alarm: Alarm, focus: Focus, guided: Guided,
  calm: Calm, breathe: Breathe, letgo: LetGo, mood: Mood, mounts: Mounts, voice: Voice,
  gear: Gear, settings: Settings, body: Body, week: Week, help: Help, output: Output, feel: Feel, night: Night,
  morning: Morning,
};
/** How soft the sea gets behind a page, 0..1. The sea is what you look at, so it is hardly touched. */
export const SOFT: Partial<Record<PageId, number>> = { music: 0, songs: 0, places: 0, sound: 0, time: 0, breathe: 0, letgo: 0, calm: .2,
  timer: 0, alarm: 0, atlas: .6, focus: .35, guided: .6, mood: .25, mounts: .6, gear: .6, settings: .6, body: .6, week: .6, help: .6, output: .6, feel: .6, night: 0, morning: 0 };
