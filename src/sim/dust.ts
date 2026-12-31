/**
 * Dust on a record, 0 = clean to 1 = filthy. All results are clamped to 0..1.
 */

import {clamp} from './springs';

/** Dust gathered per day in the sleeve. */
const DUST_PER_DAY = 0.01;
/** Share of the dust that one turn under the brush leaves behind. */
const LEFT_PER_TURN = 0.35;

/** 32-bit FNV-1a over the UTF-16 code units of `text`. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return value >>> 0;
}

/** mulberry32: a small seeded generator of numbers in 0..1. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Dust a record has when it is first seen: 0.25 to 0.7, the same every time for the same id. */
export function initialDust(recordId: string): number {
  return 0.25 + 0.45 * (hash(recordId) / 2 ** 32);
}

/** Dust after sitting in its sleeve for `days`: rises by 0.01 a day. Never decreases. */
export function accumulate(dust: number, days: number): number {
  return clamp(dust + DUST_PER_DAY * Math.max(0, days), 0, 1);
}

/**
 * Dust after `turns` revolutions under the brush: each full turn leaves 35 % of what was
 * there; fractions of a turn interpolate exponentially. Never increases.
 */
export function brushTurns(dust: number, turns: number): number {
  return clamp(dust * LEFT_PER_TURN ** Math.max(0, turns), 0, 1);
}

/**
 * Loudness of the surface noise, 0..1, for the audio engine. Grows with `dust` (a clean record
 * still has a floor of 0.04), is multiplied by the tip's `noise`, and by 2.5 when the tip does
 * not fit the groove (`mismatch`).
 */
export function crackleLevel(dust: number, tipNoise: number, mismatch: boolean): number {
  const surface = 0.04 + 0.6 * clamp(dust, 0, 1);
  return clamp(surface * tipNoise * (mismatch ? 2.5 : 1), 0, 1);
}

/**
 * Deterministic specks for drawing dust: `count` points for record `recordId`, each with a
 * radius fraction `r` in 0..1 (0 = label edge, 1 = disc edge), an angle `a` in radians and a
 * `rank` in 0..1. A speck is visible while `rank` < dust, so brushing removes the same specks
 * every time.
 */
export function specks(recordId: string, count: number): {r: number; a: number; rank: number}[] {
  const next = random(hash(recordId));
  return Array.from({length: count}, () => ({
    // The square root spreads the specks evenly over the area.
    r: Math.sqrt(next()),
    a: 2 * Math.PI * next(),
    rank: next(),
  }));
}
