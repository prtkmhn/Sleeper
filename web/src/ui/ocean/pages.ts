// The ocean's own pages, by name. One that is not here yet opens as it does on the ride, so nothing is ever missing.
import type { ComponentType } from 'react';
import type { PageId } from '../ride/kit';

export const OCEAN_PAGES: Partial<Record<PageId, ComponentType>> = {};
/** How soft the sea gets behind a page, 0..1. The sea is what you look at, so it is hardly touched. */
export const SOFT: Partial<Record<PageId, number>> = { music: 0, sound: 0, time: 0, breathe: 0, letgo: 0, calm: .2 };
