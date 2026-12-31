import type {Spring} from './types';

/**
 * Moves a spring towards `target` by `dt` seconds. Solved exactly (closed form of the damped
 * harmonic oscillator), so it is stable for any `dt` and gives the same result in one step of
 * 0.1 s as in ten steps of 0.01 s.
 *
 * @param stiffness spring constant per unit mass (omega0 squared), above 0
 * @param damping damping ratio: 1 is critically damped, below 1 overshoots, above 1 creeps
 */
export function stepSpring(
  _spring: Spring,
  _target: number,
  _stiffness: number,
  _damping: number,
  _dt: number,
): void {
  throw new Error('not implemented');
}

/** True when the spring is within `epsilon` of `target` and nearly still. */
export function isSettled(_spring: Spring, _target: number, _epsilon = 1e-3): boolean {
  throw new Error('not implemented');
}

/**
 * Frame-rate independent exponential approach: returns `current` moved towards `target`.
 * After 1 / `lambda` seconds about 63 % of the distance is covered.
 */
export function damp(_current: number, _target: number, _lambda: number, _dt: number): number {
  throw new Error('not implemented');
}

/** Moves `current` towards `target` by at most `maxStep`, never past it. */
export function approach(_current: number, _target: number, _maxStep: number): number {
  throw new Error('not implemented');
}

export function clamp(_value: number, _min: number, _max: number): number {
  throw new Error('not implemented');
}

/** Hermite smoothstep of `t` clamped to 0..1. */
export function smooth(_t: number): number {
  throw new Error('not implemented');
}
