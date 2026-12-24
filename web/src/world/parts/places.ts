import { CELL, cellOf, toCell, type PartShape } from '../../core/voices';
import { clamp } from '../math';

/** Where the nine places are on the glass, -1..1 each way. The lights you aim for and the animals living there share these. */
export const PLACE_X = .52;
/** The three rows, high to low. Near the surface the top row sits just under the waves, and the others keep their distance. */
export type Rows = readonly [number, number, number];
export const rowsUnder = (top: number): Rows => { const t = clamp(top, .1, .44), low = -.32; return [t, (t + low) / 2, low]; };

/** The nine-place column and row of a point on the glass, as the -1..1 the song is told. The lights are at exactly ±CELL. */
export const aim = (nx: number, ny: number, rows: Rows) => ({
  x: clamp(nx / PLACE_X * CELL, -1, 1),
  y: clamp((ny - rows[1]) / (rows[0] - rows[1]) * CELL, -1, 1),
});
export const spotOf = (pan: number, pitch: number, rows: Rows) => ({ x: pan / CELL * PLACE_X, y: pitch > 0 ? rows[0] : pitch < 0 ? rows[2] : rows[1] });

/** The place an animal was given, or undefined while it is free. */
export const placeOf = (shape?: PartShape) => cellOf(shape) ? toCell(shape!.pan!, shape!.pitch!) : undefined;
