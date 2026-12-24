import { CONFIG, FINISH, START, TRACK_LAST } from './config';
import type { ColorId, TileKind } from './types';

/** Classic 15×15 Ludo cross. [col,row] of the 52 shared track squares, clockwise from red's start. */
const seg = (pts: [number, number][]) => pts;
export const TRACK: [number, number][] = seg([
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6],
]);
export const HOME: Record<ColorId, [number, number][]> = {
  red: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  yellow: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};
/** yard spots in cell units (centre coordinates) */
export const YARD: Record<ColorId, [number, number][]> = {
  red: [[1.5, 1.5], [3.5, 1.5], [1.5, 3.5], [3.5, 3.5]],
  green: [[10.5, 1.5], [12.5, 1.5], [10.5, 3.5], [12.5, 3.5]],
  yellow: [[10.5, 10.5], [12.5, 10.5], [10.5, 12.5], [12.5, 12.5]],
  blue: [[1.5, 10.5], [3.5, 10.5], [1.5, 12.5], [3.5, 12.5]],
};
const FIN: Record<ColorId, [number, number]> = { red: [6.7, 7.5], green: [7.5, 6.7], yellow: [8.3, 7.5], blue: [7.5, 8.3] };
export const QUADRANT: Record<ColorId, [number, number]> = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };

/** absolute track square for a token's step count (or -1 when not on the shared track) */
export function absOf(color: ColorId, steps: number): number {
  return steps >= 0 && steps <= TRACK_LAST ? (START[color] + steps) % CONFIG.trackLength : -1;
}
export function tileAt(abs: number): TileKind | undefined {
  if (CONFIG.special.energy.includes(abs)) return 'energy';
  if (CONFIG.special.power.includes(abs)) return 'power';
}
export const TILE_ICON: Record<TileKind, string> = { energy: '🔋', power: '🎁' };
export const TILE_LABEL: Record<TileKind, string> = {
  energy: `Energy tile: +${CONFIG.gain.energyTile} energy`,
  power: 'Power tile: free Shield',
};
/** centre of a token in cell units */
export function tokenXY(color: ColorId, steps: number, idx: number): { x: number; y: number } {
  if (steps < 0) { const [x, y] = YARD[color][idx]; return { x, y }; }
  if (steps === FINISH) { const [x, y] = FIN[color]; const o = (idx - 1.5) * 0.28; return color === 'red' || color === 'yellow' ? { x, y: y + o } : { x: x + o, y }; }
  const [cx, cy] = steps <= TRACK_LAST ? TRACK[absOf(color, steps)] : HOME[color][steps - 51];
  return { x: cx + 0.5, y: cy + 0.5 };
}
