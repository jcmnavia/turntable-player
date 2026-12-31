import {describe, expect, it} from 'vitest';
import {omegaOf} from './constants';
import {BRAKE_DECEL, MOTOR_ACCEL, stepPlatter} from './platter';
import type {PlatterDrive, PlatterState} from './types';

const LP = omegaOf(33);
const motor: PlatterDrive = {mode: 'motor', targetOmega: LP};

/** The platter after each step of `dt` seconds, for `seconds`. */
function run(
  drive: PlatterDrive,
  omega: number,
  seconds: number,
  dt = 1 / 120,
): (PlatterState & {time: number})[] {
  const platter: PlatterState = {angle: 0, omega};
  return Array.from({length: Math.round(seconds / dt)}, (_, i) => {
    stepPlatter(platter, drive, dt);
    return {...platter, time: (i + 1) * dt};
  });
}

describe('stepPlatter under the motor', () => {
  it('reaches 33⅓ rpm from rest in 0.6 to 0.8 s', () => {
    const arrived = run(motor, 0, 2).find((s) => Math.abs(s.omega - LP) <= 0.01 * LP);
    expect(arrived?.time).toBeGreaterThan(0.6);
    expect(arrived?.time).toBeLessThan(0.8);
  });

  it.each([1 / 120, 0.1])('never overshoots, in steps of %s s', (dt) => {
    const path = run(motor, 0, 2, dt);
    expect(Math.max(...path.map((s) => s.omega))).toBeLessThanOrEqual(LP);
    expect(path.at(-1)?.omega).toBeCloseTo(LP, 6);
  });

  it('never accelerates harder than the motor can, speeding up or slowing down', () => {
    expect(run(motor, 0, 0.1).at(-1)?.omega).toBeCloseTo(MOTOR_ACCEL * 0.1, 9);
    expect(run(motor, 3 * LP, 0.1).at(-1)?.omega).toBeCloseTo(3 * LP - MOTOR_ACCEL * 0.1, 9);
  });

  it('turns by omega times the time at constant speed', () => {
    const end = run(motor, LP, 1).at(-1);
    expect(end?.omega).toBe(LP);
    expect(end?.angle).toBeCloseTo(LP, 9);
  });

  it('gives the same result within 2 % in large and in small steps', () => {
    const large = run(motor, 0, 1, 0.1).at(-1)!;
    const small = run(motor, 0, 1, 0.005).at(-1)!;
    expect(Math.abs(large.omega / small.omega - 1)).toBeLessThan(0.02);
    expect(Math.abs(large.angle / small.angle - 1)).toBeLessThan(0.02);
  });
});

describe('stepPlatter under the brake', () => {
  const brake: PlatterDrive = {mode: 'brake'};

  it.each([1, -1])('stops from 33⅓ rpm in 0.4 to 0.6 s and stays stopped (%s)', (direction) => {
    const path = run(brake, direction * LP, 2);
    const stopped = path.findIndex((s) => s.omega === 0);
    expect(path[stopped].time).toBeGreaterThan(0.4);
    expect(path[stopped].time).toBeLessThan(0.6);
    expect(path.slice(stopped).every((s) => s.omega === 0)).toBe(true);
    expect(path.slice(0, stopped).every((s) => Math.sign(s.omega) === direction)).toBe(true);
    expect(Math.sign(path[stopped].angle)).toBe(direction);
  });

  it('slows at the brake deceleration', () => {
    expect(run(brake, LP, 0.1).at(-1)?.omega).toBeCloseTo(LP - BRAKE_DECEL * 0.1, 9);
  });
});

describe('stepPlatter coasting', () => {
  const coast: PlatterDrive = {mode: 'coast'};

  it.each([1, -1])('comes to rest from 33⅓ rpm in 5 to 9 s without reversing (%s)', (direction) => {
    const path = run(coast, direction * LP, 12);
    const stopped = path.findIndex((s) => s.omega === 0);
    expect(path[stopped].time).toBeGreaterThan(5);
    expect(path[stopped].time).toBeLessThan(9);
    expect(path.slice(stopped).every((s) => s.omega === 0)).toBe(true);
    expect(path.slice(0, stopped).every((s) => Math.sign(s.omega) === direction)).toBe(true);
    expect(Math.sign(path[stopped].angle)).toBe(direction);
  });
});

describe('stepPlatter under a hand', () => {
  it.each([6, -6])(
    'is within a twentieth of the hand after 0.1 s from rest (%s rad/s)',
    (handOmega) => {
      const end = run({mode: 'hand', handOmega}, 0, 0.1).at(-1)!;
      expect(Math.abs(end.omega - handOmega)).toBeLessThan(0.05 * Math.abs(handOmega));
    },
  );

  it('closes the gap with a time constant of 30 ms', () => {
    const end = run({mode: 'hand', handOmega: 1}, 0, 0.03, 0.01).at(-1)!;
    expect(end.omega).toBeCloseTo(1 - 1 / Math.E, 9);
  });

  it('turns backwards with a hand going backwards', () => {
    expect(run({mode: 'hand', handOmega: -6}, 0, 0.5).at(-1)!.angle).toBeLessThan(-2);
  });
});
