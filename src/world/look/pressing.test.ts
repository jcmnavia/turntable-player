import {describe, expect, it} from 'vitest';
import type {Pressing} from '../../data/types';
import {opacityOf, seedOf, seeThrough} from './pressing';

const PRESSINGS: Pressing[] = [
  {name: 'Neon orange vinyl', color: '#ff5412', pattern: 'plain', clear: 0.25},
  {
    name: 'Clear vinyl with a blue splash',
    color: '#e9f1f2',
    pattern: 'splash',
    second: '#2f8fd8',
    clear: 0.85,
  },
  {name: 'Gold and green marbled vinyl', color: '#a9862c', pattern: 'marble', second: '#4f7a1f'},
  {name: 'Brown marbled vinyl', color: '#7a3b14', pattern: 'marble', second: '#1c0d07'},
  {name: 'White vinyl with red splatter', color: '#f2efe8', pattern: 'splatter', second: '#c8202a'},
];

const solid: Pressing = {name: 'Red vinyl', color: '#c8202a', pattern: 'plain'};

describe('seeThrough', () => {
  it('is true only for a pressing that lets something through', () => {
    expect(seeThrough(solid)).toBe(false);
    expect(seeThrough({...solid, clear: 0})).toBe(false);
    expect(seeThrough({...solid, clear: 0.25})).toBe(true);
    expect(seeThrough({...solid, clear: 1})).toBe(true);
  });
});

describe('opacityOf', () => {
  it('is solid without any clearness', () => {
    expect(opacityOf(solid)).toEqual({first: 1, second: 1});
  });

  it.each([
    [0.25, 0.7675, 0.918625],
    [0.85, 0.2095, 0.723325],
  ])('lets less through where the second colour lies (clear %f)', (clear, first, second) => {
    const opacity = opacityOf({...solid, clear});
    expect(opacity.first).toBeCloseTo(first, 9);
    expect(opacity.second).toBeCloseTo(second, 9);
  });
});

describe('seedOf', () => {
  it('gives two equal pressings the same number', () => {
    for (const pressing of PRESSINGS) {
      expect(seedOf({...pressing})).toBe(seedOf(pressing));
    }
  });

  it('gives pressings in different colours different numbers', () => {
    expect(new Set(PRESSINGS.map(seedOf)).size).toBe(PRESSINGS.length);
  });

  it('changes with the vinyl, with the second colour and with the pattern, each on its own', () => {
    const marble: Pressing = {name: 'm', color: '#7a3b14', pattern: 'marble', second: '#1c0d07'};
    const seed = seedOf(marble);
    expect(seedOf({...marble, color: '#7a3b15'})).not.toBe(seed);
    expect(seedOf({...marble, second: '#1c0d08'})).not.toBe(seed);
    expect(seedOf({...marble, pattern: 'splatter'})).not.toBe(seed);
    // Its name and how clear it is do not move the pattern.
    expect(seedOf({...marble, name: 'another', clear: 0.5})).toBe(seed);
  });

  it('stays in [0, 1)', () => {
    for (const pressing of [...PRESSINGS, solid]) {
      expect(seedOf(pressing)).toBeGreaterThanOrEqual(0);
      expect(seedOf(pressing)).toBeLessThan(1);
    }
  });
});
