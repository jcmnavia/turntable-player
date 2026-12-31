import {approach, clamp, damp} from './springs';
import type {PlatterDrive, PlatterState} from './types';

/** Fastest the motor can accelerate the platter, rad/s². Reaches 33⅓ rpm in about 0.7 s. */
export const MOTOR_ACCEL = 5.2;
/** Electronic brake, rad/s². Stops 33⅓ rpm in about 0.5 s. */
export const BRAKE_DECEL = 7.2;

/** Longest sub-step of the integration, seconds. */
const MAX_STEP = 1 / 240;
/** How hard the motor pulls towards its target, per second, before `MOTOR_ACCEL` caps it. */
const MOTOR_GAIN = 16;
/** Bearing friction while coasting: a part that grows with speed (1/s) and a constant one (rad/s²). */
const VISCOUS_FRICTION = 0.35;
const DRY_FRICTION = 0.25;
/** Time constant with which the platter follows a hand, seconds. */
const HAND_TIME = 0.03;

/** Angular speed one sub-step of `h` seconds after `omega`. */
function nextOmega(omega: number, drive: PlatterDrive, h: number): number {
  switch (drive.mode) {
    case 'motor': {
      const accel = clamp((drive.targetOmega - omega) * MOTOR_GAIN, -MOTOR_ACCEL, MOTOR_ACCEL);
      return omega + accel * h;
    }
    case 'brake':
      return approach(omega, 0, BRAKE_DECEL * h);
    case 'coast':
      return approach(omega, 0, (VISCOUS_FRICTION * Math.abs(omega) + DRY_FRICTION) * h);
    case 'hand':
      return damp(omega, drive.handOmega, 1 / HAND_TIME, h);
  }
}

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
export function stepPlatter(platter: PlatterState, drive: PlatterDrive, dt: number): void {
  if (dt <= 0) return;
  const steps = Math.ceil(dt / MAX_STEP);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    platter.omega = nextOmega(platter.omega, drive, h);
    platter.angle += platter.omega * h;
  }
}
