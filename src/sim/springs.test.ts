import {describe, expect, it} from 'vitest';
import {approach, clamp, damp, isSettled, smooth, stepSpring} from './springs';
import type {Spring} from './types';

const STIFFNESS = 120;
const REGIMES = [
  ['under-damped', 0.3],
  ['critically damped', 1],
  ['a hair off critical', 1 + 1e-9],
  ['over-damped', 2.5],
] as const;

/** Every position of a spring let go at rest at 0 and pulled towards 1. */
function release(damping: number): number[] {
  const spring: Spring = {x: 0, v: 0};
  return Array.from({length: 600}, () => {
    stepSpring(spring, 1, STIFFNESS, damping, 1 / 120);
    return spring.x;
  });
}

describe('stepSpring', () => {
  it.each(REGIMES)('converges to the target, %s', (_name, damping) => {
    const spring: Spring = {x: -2, v: 5};
    for (let i = 0; i < 1000; i++) stepSpring(spring, 1, STIFFNESS, damping, 0.01);
    expect(spring.x).toBeCloseTo(1, 6);
    expect(spring.v).toBeCloseTo(0, 6);
  });

  it.each(REGIMES)('gives the same result in one step or in ten, %s', (_name, damping) => {
    const once: Spring = {x: 0.2, v: -3};
    const tenTimes: Spring = {...once};
    stepSpring(once, 1, STIFFNESS, damping, 0.1);
    for (let i = 0; i < 10; i++) stepSpring(tenTimes, 1, STIFFNESS, damping, 0.01);
    expect(Math.abs(once.x - tenTimes.x)).toBeLessThan(1e-9);
    expect(Math.abs(once.v - tenTimes.v)).toBeLessThan(1e-9);
    expect(once.x).not.toBeCloseTo(0.2, 3);
  });

  it.each(REGIMES)('follows the equation of a damped oscillator, %s', (_name, damping) => {
    const h = 1e-4;
    const at = (t: number): Spring => {
      const spring: Spring = {x: 0.2, v: -3};
      stepSpring(spring, 1, STIFFNESS, damping, t);
      return spring;
    };
    const before = at(0.05 - h);
    const now = at(0.05);
    const after = at(0.05 + h);
    const acceleration = (after.v - before.v) / (2 * h);
    const friction = 2 * damping * Math.sqrt(STIFFNESS);
    expect((after.x - before.x) / (2 * h)).toBeCloseTo(now.v, 4);
    expect(acceleration).toBeCloseTo(-STIFFNESS * (now.x - 1) - friction * now.v, 3);
  });

  it('never crosses the target when critically damped and starting at rest', () => {
    const path = release(1);
    expect(Math.max(...path)).toBeLessThanOrEqual(1);
    expect(path.at(-1)).toBeCloseTo(1, 6);
  });

  it('overshoots with a damping ratio of 0.3', () => {
    expect(Math.max(...release(0.3))).toBeGreaterThan(1.1);
  });

  it('changes nothing for a step of no time or negative time', () => {
    const spring: Spring = {x: 0.2, v: -3};
    stepSpring(spring, 1, STIFFNESS, 0.5, 0);
    stepSpring(spring, 1, STIFFNESS, 0.5, -0.1);
    expect(spring).toEqual({x: 0.2, v: -3});
  });
});

describe('isSettled', () => {
  it('needs the spring both close to the target and nearly still', () => {
    expect(isSettled({x: 1.0005, v: -0.0005}, 1)).toBe(true);
    expect(isSettled({x: 1.002, v: 0}, 1)).toBe(false);
    expect(isSettled({x: 0.998, v: 0}, 1)).toBe(false);
    expect(isSettled({x: 1, v: 0.002}, 1)).toBe(false);
    expect(isSettled({x: 1, v: -0.002}, 1)).toBe(false);
  });

  it('takes another epsilon', () => {
    expect(isSettled({x: 1.05, v: 0.05}, 1, 0.1)).toBe(true);
  });
});

describe('damp', () => {
  it('covers 1 - 1/e of the distance after 1 / lambda seconds', () => {
    expect(damp(2, 10, 4, 0.25)).toBeCloseTo(2 + 8 * (1 - 1 / Math.E), 9);
    expect(damp(10, 2, 4, 0.25)).toBeCloseTo(10 - 8 * (1 - 1 / Math.E), 9);
  });
});

describe('approach', () => {
  it('moves by at most the step, upwards and downwards', () => {
    expect(approach(0, 1, 0.3)).toBeCloseTo(0.3, 12);
    expect(approach(0, -1, 0.3)).toBeCloseTo(-0.3, 12);
  });

  it('never passes the target, from either side', () => {
    expect(approach(0.9, 1, 0.3)).toBe(1);
    expect(approach(1.1, 1, 0.3)).toBe(1);
  });
});

describe('clamp', () => {
  it('holds a value between the two ends', () => {
    expect(clamp(-1, 0, 2)).toBe(0);
    expect(clamp(1.5, 0, 2)).toBe(1.5);
    expect(clamp(3, 0, 2)).toBe(2);
  });
});

describe('smooth', () => {
  it('eases from 0 to 1 along 3t² - 2t³', () => {
    expect(smooth(0)).toBe(0);
    expect(smooth(0.25)).toBeCloseTo(0.15625, 12);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(1)).toBe(1);
  });

  it('clamps its input', () => {
    expect(smooth(-2)).toBe(0);
    expect(smooth(3)).toBe(1);
  });
});
