import type {PlatterDrive, PlatterState} from './types';

/** Fastest the motor can accelerate the platter, rad/s². Reaches 33⅓ rpm in about 0.7 s. */
export const MOTOR_ACCEL = 5.2;
/** Electronic brake, rad/s². Stops 33⅓ rpm in about 0.5 s. */
export const BRAKE_DECEL = 7.2;

/**
 * Advances the platter by `dt` seconds under `drive`, mutating `platter`.
 *
 * - `motor`: accelerates (or slows) towards `targetOmega`, never faster than `MOTOR_ACCEL`,
 *   and eases into the target without overshoot. From rest it is within 1 % of 33⅓ rpm after
 *   0.6 to 0.8 s.
 * - `brake`: slows at `BRAKE_DECEL` to exactly 0 (never reverses). From 33⅓ rpm it is at rest
 *   after 0.4 to 0.6 s.
 * - `coast`: bearing friction only. From 33⅓ rpm it comes to rest after 5 to 9 s, and it works
 *   for negative `omega` too (towards 0).
 * - `hand`: follows `handOmega` with a time constant of about 30 ms, in either direction.
 *
 * `angle` integrates `omega`. Any `dt` up to 0.1 s gives the same result as smaller steps to
 * within 2 %.
 */
export function stepPlatter(_platter: PlatterState, _drive: PlatterDrive, _dt: number): void {
  throw new Error('not implemented');
}
