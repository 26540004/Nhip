/**
 * Pixel art for the mascot (16 × 16 sitting, 16 × 12 walking). Letters are colour keys of
 * `MascotPalette`: o outline · f fur · s stripes · c belly · p pink · e eyes · w eye shine.
 * The same grids are drawn in both themes; only the palette changes (Mực is a black cat with
 * a neon outline, Mochi an orange tabby).
 */
import type { MascotPalette } from '../../theme/tokens';

export type PixelKey = Exclude<keyof MascotPalette, 'glow'>;

export const SIT = [
  '..o........o....',
  '.opo......opo...',
  '.opfoooooofpo...',
  '.offfsffsfffo...',
  '.offffffffffo...',
  '.offweffweffo...',
  '.offeeffeeffo...',
  '.opffcppcffpo...',
  '.offccooccffo.o.',
  '..ooffffffoo.ofo',
  '..offccccffo.oso',
  '..ofsccccsfo.ofo',
  '..offccccffoofo.',
  '..offccccffofo..',
  '..occoffoccoo...',
  '..oooooooooo....',
];

const SIDE_TOP = [
  '...........o..o.',
  '..........opoopo',
  '.o........offffo',
  '.of.......offefo',
  '.of......offfcpo',
  '..ofoooooffffcco',
  '..offfsffsfffco.',
  '..offsffsffffco.',
  '..offffffffffco.',
  '...occccccccco..',
];
export const WALK_A = [...SIDE_TOP, '...ofo.....ofo..', '...oco.....oco..'];
export const WALK_B = [...SIDE_TOP, '....ofo...ofo...', '....oco...oco...'];

export const HEART = ['.p.p.', 'ppppp', '.ppp.', '..p..'];

const key = (x: number, y: number) => `${x},${y}`;
export const EYES = new Set(['4,5', '5,5', '8,5', '9,5', '4,6', '5,6', '8,6', '9,6']);
export const TAIL = new Set(['14,8', '13,9', '14,9', '15,9', '13,10', '14,10', '15,10', '13,11', '14,11', '15,11']);
/** Closed eyes: the top row of each eye becomes fur, leaving a sleepy line. */
export const CLOSED_EYES: Record<string, PixelKey> = { '4,5': 'f', '5,5': 'f', '8,5': 'f', '9,5': 'f' };

export interface Run {
  x: number;
  y: number;
  w: number;
  k: PixelKey;
}

/**
 * Merges horizontal runs of same-coloured pixels, so a 16 × 16 cat is ~60 rectangles instead
 * of 256. `keep` filters pixels (e.g. only the eyes); `override` recolours some.
 */
export function toRuns(
  grid: readonly string[],
  keep: (x: number, y: number) => boolean = () => true,
  override: Record<string, PixelKey> = {},
): Run[] {
  const out: Run[] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const at = (i: number) => (override[key(i, y)] ?? row[i]) as PixelKey | '.';
      const ch = at(x);
      if (ch === '.' || !keep(x, y)) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < row.length && keep(x + w, y) && at(x + w) === ch) w += 1;
      out.push({ x, y, w, k: ch });
      x += w;
    }
  });
  return out;
}

const inSet = (s: Set<string>) => (x: number, y: number) => s.has(key(x, y));
const notIn =
  (...sets: Set<string>[]) =>
  (x: number, y: number) =>
    sets.every((s) => !s.has(key(x, y)));

/** Precomputed layers of the sitting cat. */
export const SIT_LAYERS = {
  body: toRuns(SIT, notIn(EYES, TAIL)),
  tail: toRuns(SIT, inSet(TAIL)),
  eyesOpen: toRuns(SIT, inSet(EYES)),
  eyesClosed: toRuns(SIT, inSet(EYES), CLOSED_EYES),
};
export const WALK_FRAMES = [toRuns(WALK_A), toRuns(WALK_B)];
export const HEART_RUNS = toRuns(HEART);
