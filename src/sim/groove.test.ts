import {describe, expect, it} from 'vitest';
import {BAND_GAP, FORMATS} from './constants';
import {layoutSide, locate, radiusOf, splitSides} from './groove';
import type {RecordFormat} from './types';

const NAMES: RecordFormat[] = ['lp12', 'shellac10'];

describe('layoutSide', () => {
  it.each(NAMES)('fills an %s with three equal bands for three equal tracks', (format) => {
    const {firstRadius, lastRadius} = FORMATS[format];
    const {bands} = layoutSide(format, [200, 200, 200]);
    const widths = bands.map((b) => b.start - b.end);
    expect(bands).toHaveLength(3);
    expect(widths[1]).toBeCloseTo(widths[0], 12);
    expect(widths[2]).toBeCloseTo(widths[0], 12);
    expect(bands[0].start).toBe(firstRadius);
    expect(bands[2].end).toBeCloseTo(lastRadius, 12);
  });

  it('makes each band as wide as its track is long', () => {
    const [a, b, c] = layoutSide('lp12', [60, 120, 180]).bands.map((band) => band.start - band.end);
    expect(b / a).toBeCloseTo(2, 9);
    expect(c / a).toBeCloseTo(3, 9);
  });

  it('leaves a gap between neighbouring bands', () => {
    const {bands} = layoutSide('lp12', [60, 120, 180]);
    expect(bands[0].end - bands[1].start).toBeCloseTo(BAND_GAP, 12);
    expect(bands[1].end - bands[2].start).toBeCloseTo(BAND_GAP, 12);
  });

  it('keeps its own copy of the durations, with 1 s for any of 0 or less', () => {
    const durations = [0, -5, 2];
    const layout = layoutSide('lp12', durations);
    expect(layout.format).toBe('lp12');
    expect(layout.durations).toEqual([1, 1, 2]);
    expect(durations).toEqual([0, -5, 2]);
    const [a, b, c] = layout.bands.map((band) => band.start - band.end);
    expect(b).toBeCloseTo(a, 12);
    expect(c).toBeCloseTo(2 * a, 12);
  });

  it('has no bands for a side with no tracks', () => {
    expect(layoutSide('shellac10', [])).toEqual({format: 'shellac10', bands: [], durations: []});
  });
});

describe('locate', () => {
  it('finds the band and fraction of a radius that radiusOf gave', () => {
    const layout = layoutSide('lp12', [100, 250, 40, 310]);
    for (const [band, fraction] of [
      [0, 0.001],
      [1, 0.5],
      [2, 0.25],
      [3, 0.999],
    ]) {
      const found = locate(layout, radiusOf(layout, band, fraction));
      expect(found).toEqual({zone: 'band', band, fraction: expect.closeTo(fraction, 9)});
    }
  });

  it.each(NAMES)('names every zone of an %s from the edge inwards', (format) => {
    const spec = FORMATS[format];
    const layout = layoutSide(format, [100, 200]);
    const [first, second] = layout.bands;
    const zone = (radius: number) => locate(layout, radius);
    const hair = 1e-6;

    expect(zone(spec.outerRadius + hair)).toEqual({zone: 'outside'});
    expect(zone(spec.outerRadius)).toEqual({zone: 'leadIn'});
    expect(zone(first.start + hair)).toEqual({zone: 'leadIn'});
    expect(zone(first.start)).toEqual({zone: 'band', band: 0, fraction: 0});
    expect(zone(first.end)).toEqual({zone: 'band', band: 0, fraction: 1});
    expect(zone(first.end - hair)).toEqual({zone: 'gap', next: 1});
    expect(zone(second.start + hair)).toEqual({zone: 'gap', next: 1});
    expect(zone(second.start)).toEqual({zone: 'band', band: 1, fraction: 0});
    expect(zone(second.end)).toEqual({zone: 'band', band: 1, fraction: 1});
    expect(zone(second.end - hair)).toEqual({zone: 'runOut'});
    expect(zone(spec.runOutRadius)).toEqual({zone: 'runOut'});
    expect(zone(spec.labelRadius)).toEqual({zone: 'runOut'});
    expect(zone(spec.labelRadius - hair)).toEqual({zone: 'label'});
  });

  it.each(NAMES)('goes from lead-in to run-out on an empty side of an %s', (format) => {
    const spec = FORMATS[format];
    const zone = (radius: number) => locate(layoutSide(format, []), radius).zone;
    const hair = 1e-6;

    expect(zone(spec.outerRadius + hair)).toBe('outside');
    expect(zone(spec.firstRadius)).toBe('leadIn');
    expect(zone(spec.runOutRadius)).toBe('leadIn');
    expect(zone(spec.runOutRadius - hair)).toBe('runOut');
    expect(zone(spec.labelRadius)).toBe('runOut');
    expect(zone(spec.labelRadius - hair)).toBe('label');
  });
});

describe('radiusOf', () => {
  const layout = layoutSide('lp12', [100, 200]);
  const [first, second] = layout.bands;

  it('runs from the start of the band to its end', () => {
    expect(radiusOf(layout, 1, 0)).toBe(second.start);
    expect(radiusOf(layout, 1, 1)).toBeCloseTo(second.end, 12);
    expect(radiusOf(layout, 0, 0.5)).toBeCloseTo((first.start + first.end) / 2, 12);
  });

  it('clamps the fraction to the band', () => {
    expect(radiusOf(layout, 0, -1)).toBe(first.start);
    expect(radiusOf(layout, 0, 2)).toBeCloseTo(first.end, 12);
  });

  it.each([-1, 2, 0.5])('refuses band %s of two', (band) => {
    expect(() => radiusOf(layout, band, 0.5)).toThrow(RangeError);
  });
});

describe('splitSides', () => {
  it.each([
    [[300, 300, 300, 300], 2],
    [[600, 100, 100], 1],
    [[100, 100, 600], 2],
    [[100, 100, 100], 1],
    [[500, 1], 1],
    [[200], 1],
    [[], 0],
  ])('puts the right number of %j on side A', (durations, onSideA) => {
    expect(splitSides(durations)).toBe(onSideA);
  });
});
