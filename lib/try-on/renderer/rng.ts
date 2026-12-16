/**
 * Repeatable randomness.
 *
 * Glitter and shimmer need scattered specks, but scattering them freshly on
 * every frame would make a nail crawl while you look at it, and would make the
 * saved picture differ from the preview. So every speck comes from a seed built
 * out of the nail and the finish: the same nail always sparkles the same way.
 */

/** Turns a name like "ring:glitter" into a seed. FNV-1a: tiny and well spread. */
export function hashSeed(text: string): number {
  let hash = 0x81_1c_9d_c5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01_00_01_93);
  }
  return hash >>> 0;
}

export type Random = () => number;

/** mulberry32: a very small generator that is plenty good enough for sparkle. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The generator for one nail's finish. Same nail and finish, same specks. */
export function randomFor(nailId: string, finishId: string): Random {
  return seededRandom(hashSeed(`${nailId}:${finishId}`));
}

/** A number somewhere between two bounds. */
export function between(random: Random, low: number, high: number): number {
  return low + random() * (high - low);
}
