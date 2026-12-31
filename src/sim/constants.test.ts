import {describe, expect, it} from 'vitest';
import {DECK, FORMATS, omegaOf, STYLI, STYLUS_ORDER, surfaceY} from './constants';

describe('constants', () => {
  it('turns 33⅓ rpm into radians per second', () => {
    expect(omegaOf(33)).toBeCloseTo((100 / 3 / 60) * 2 * Math.PI, 6);
  });

  it('applies the pitch fader as a fraction of the speed', () => {
    expect(omegaOf(45, 0.08) / omegaOf(45)).toBeCloseTo(1.08, 6);
  });

  it('orders every format from the edge inwards', () => {
    for (const f of Object.values(FORMATS)) {
      expect(f.outerRadius).toBeGreaterThan(f.leadInRadius);
      expect(f.leadInRadius).toBeGreaterThan(f.firstRadius);
      expect(f.firstRadius).toBeGreaterThan(f.lastRadius);
      expect(f.lastRadius).toBeGreaterThan(f.runOutRadius);
      expect(f.runOutRadius).toBeGreaterThan(f.labelRadius);
      expect(f.outerRadius).toBeLessThan(DECK.platter.radius);
    }
  });

  it('raises the playing surface by the thickness of the record', () => {
    expect(surfaceY('lp12') - surfaceY(null)).toBeCloseTo(FORMATS.lp12.thickness, 9);
  });

  it('lists every stylus once', () => {
    expect([...STYLUS_ORDER].sort()).toEqual(Object.keys(STYLI).sort());
  });
});
