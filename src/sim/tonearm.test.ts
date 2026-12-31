import {describe, expect, it} from 'vitest';
import {DECK} from './constants';
import {radiusAtYaw, stylusPosition, yawForRadius, yawTowards} from './tonearm';

const {pivot, length, restYaw, maxYaw} = DECK.arm;
/** Distance between the two vertical axes: the arm's pivot and the spindle. */
const APART = Math.hypot(pivot.x - DECK.spindle.x, pivot.z - DECK.spindle.z);

describe('stylusPosition', () => {
  it('puts the stylus in its rest at the rest yaw', () => {
    const rest = stylusPosition(0.035);
    expect(rest.x).toBeCloseTo(0.1516, 3);
    expect(rest.z).toBeCloseTo(0.1449, 3);
  });
});

describe('yawForRadius', () => {
  it('is undone by radiusAtYaw over every radius a record needs', () => {
    for (let i = 6; i <= 40; i++) {
      const radius = i * 0.005;
      expect(Math.abs(radiusAtYaw(yawForRadius(radius)) - radius)).toBeLessThan(1e-4);
    }
  });

  it('finds the first groove and the run-out of an LP', () => {
    expect(Math.abs(yawForRadius(0.1455) - 0.504)).toBeLessThan(0.01);
    expect(Math.abs(yawForRadius(0.054) - 0.913)).toBeLessThan(0.01);
  });

  it('gives the nearest radius the arm can reach when asked for more or less', () => {
    expect(radiusAtYaw(yawForRadius(0))).toBeCloseTo(Math.abs(APART - length), 9);
    expect(radiusAtYaw(yawForRadius(10))).toBeCloseTo(APART + length, 9);
  });
});

describe('radiusAtYaw', () => {
  it('shrinks all the way from the rest to the stop', () => {
    const radii = Array.from({length: 101}, (_, i) =>
      radiusAtYaw(restYaw + ((maxYaw - restYaw) * i) / 100),
    );
    expect(radii.every((radius, i) => i === 0 || radius < radii[i - 1])).toBe(true);
  });
});

describe('yawTowards', () => {
  it('points the arm at a point on its arc', () => {
    const {x, z} = stylusPosition(0.6);
    expect(yawTowards(x, z)).toBeCloseTo(0.6, 9);
  });

  it('points the arm at a point off its arc', () => {
    expect(yawTowards(pivot.x - 0.05, pivot.z + 0.05)).toBeCloseTo(Math.PI / 4, 9);
  });

  it('stops at the rest for a point behind it', () => {
    expect(yawTowards(pivot.x + 0.1, pivot.z + 0.2)).toBe(restYaw);
  });

  it('stops at the mechanical stop for a point past it', () => {
    expect(yawTowards(pivot.x - 0.2, pivot.z)).toBe(maxYaw);
  });
});
