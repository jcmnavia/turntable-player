/**
 * Dust on a record, 0 = clean to 1 = filthy. All results are clamped to 0..1.
 */

/** Dust a record has when it is first seen: 0.25 to 0.7, the same every time for the same id. */
export function initialDust(_recordId: string): number {
  throw new Error('not implemented');
}

/** Dust after sitting in its sleeve for `days`: rises by 0.01 a day. Never decreases. */
export function accumulate(_dust: number, _days: number): number {
  throw new Error('not implemented');
}

/**
 * Dust after `turns` revolutions under the brush: each full turn leaves 35 % of what was
 * there; fractions of a turn interpolate exponentially. Never increases.
 */
export function brushTurns(_dust: number, _turns: number): number {
  throw new Error('not implemented');
}

/**
 * Loudness of the surface noise, 0..1, for the audio engine. Grows with `dust` (a clean record
 * still has a floor of 0.04), is multiplied by the tip's `noise`, and by 2.5 when the tip does
 * not fit the groove (`mismatch`).
 */
export function crackleLevel(_dust: number, _tipNoise: number, _mismatch: boolean): number {
  throw new Error('not implemented');
}

/**
 * Deterministic specks for drawing dust: `count` points for record `recordId`, each with a
 * radius fraction `r` in 0..1 (0 = label edge, 1 = disc edge), an angle `a` in radians and a
 * `rank` in 0..1. A speck is visible while `rank` < dust, so brushing removes the same specks
 * every time.
 */
export function specks(_recordId: string, _count: number): {r: number; a: number; rank: number}[] {
  throw new Error('not implemented');
}
