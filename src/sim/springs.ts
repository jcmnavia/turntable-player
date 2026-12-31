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
  spring: Spring,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): void {
  if (dt <= 0) return;
  const omega0 = Math.sqrt(stiffness);
  const y0 = spring.x - target;
  const v0 = spring.v;
  let y: number;
  let v: number;
  if (Math.abs(damping - 1) <= 1e-6) {
    const rate = v0 + omega0 * y0;
    const decay = Math.exp(-omega0 * dt);
    y = (y0 + rate * dt) * decay;
    v = (v0 - omega0 * rate * dt) * decay;
  } else if (damping < 1) {
    const sigma = damping * omega0;
    const omegaD = omega0 * Math.sqrt(1 - damping * damping);
    const b = (v0 + sigma * y0) / omegaD;
    const decay = Math.exp(-sigma * dt);
    const cos = Math.cos(omegaD * dt);
    const sin = Math.sin(omegaD * dt);
    y = decay * (y0 * cos + b * sin);
    v = decay * ((b * omegaD - sigma * y0) * cos - (y0 * omegaD + sigma * b) * sin);
  } else {
    const root = Math.sqrt(damping * damping - 1);
    const r1 = -omega0 * (damping - root);
    const r2 = -omega0 * (damping + root);
    const c1 = (v0 - r2 * y0) / (r1 - r2);
    const c2 = y0 - c1;
    const e1 = Math.exp(r1 * dt);
    const e2 = Math.exp(r2 * dt);
    y = c1 * e1 + c2 * e2;
    v = c1 * r1 * e1 + c2 * r2 * e2;
  }
  spring.x = target + y;
  spring.v = v;
}

/** True when the spring is within `epsilon` of `target` and nearly still. */
export function isSettled(spring: Spring, target: number, epsilon = 1e-3): boolean {
  return Math.abs(spring.x - target) < epsilon && Math.abs(spring.v) < epsilon;
}

/**
 * Frame-rate independent exponential approach: returns `current` moved towards `target`.
 * After 1 / `lambda` seconds about 63 % of the distance is covered.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * dt);
}

/** Moves `current` towards `target` by at most `maxStep`, never past it. */
export function approach(current: number, target: number, maxStep: number): number {
  return target + Math.sign(current - target) * Math.max(0, Math.abs(current - target) - maxStep);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Hermite smoothstep of `t` clamped to 0..1. */
export function smooth(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
