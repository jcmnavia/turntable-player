import {describe, expect, it} from 'vitest';
import {FORMATS} from '../../../sim/constants';
import type {SideLayout} from '../../../sim/types';
import {grooveProfile} from './index';

const layout: SideLayout = {
  format: 'lp12',
  bands: [
    {start: 0.1455, end: 0.11},
    {start: 0.1088, end: 0.062},
  ],
  durations: [180, 240],
};

const {labelRadius, outerRadius} = FORMATS.lp12;

/** The radius that index `i` of a profile of `steps` values stands for. */
const radiusAt = (i: number, steps: number) =>
  labelRadius + ((outerRadius - labelRadius) * i) / (steps - 1);

/** The values, with their radii, between `inner` and `outer` (not including either edge). */
function between(data: Uint8Array, inner: number, outer: number) {
  return [...data]
    .map((value, i) => ({value, radius: radiusAt(i, data.length)}))
    .filter(({radius}) => radius > inner && radius < outer);
}

describe('grooveProfile', () => {
  it('has one value per step, 2048 unless told otherwise, and keeps the layout', () => {
    expect(grooveProfile(layout).data).toHaveLength(2048);
    expect(grooveProfile(layout, 500).data).toHaveLength(500);
    expect(grooveProfile(layout, 500).layout).toBe(layout);
  });

  it('is grooved inside the bands and smooth in the gap between them', () => {
    const {data} = grooveProfile(layout);
    for (const band of layout.bands) {
      const inside = between(data, band.end, band.start);
      expect(inside.length).toBeGreaterThan(100);
      for (const {value} of inside) expect(value).toBeGreaterThan(150);
    }
    const gap = between(data, 0.1088, 0.11);
    expect(gap.length).toBeGreaterThan(10);
    for (const {value} of gap) expect(value).toBeLessThan(100);
  });

  it('ripples inside a band so that it is not flat', () => {
    const inside = between(grooveProfile(layout).data, 0.062, 0.1088);
    expect(new Set(inside.map(({value}) => value)).size).toBeGreaterThan(20);
  });

  it('draws three spiral lines in the lead-in and four in the run-out, evenly spaced', () => {
    const {data} = grooveProfile(layout);
    const lines = (inner: number, outer: number) =>
      between(data, inner, outer).filter(({value}) => value === 160);
    const leadIn = lines(0.1455, outerRadius);
    const runOut = lines(labelRadius, 0.062);
    expect(leadIn).toHaveLength(3);
    expect(runOut).toHaveLength(4);
    const step = (outerRadius - labelRadius) / 2047;
    leadIn.forEach((line, k) => {
      const even = 0.1455 + ((outerRadius - 0.1455) * (k + 1)) / 4;
      expect(Math.abs(line.radius - even)).toBeLessThan(step);
    });
    runOut.forEach((line, k) => {
      const even = labelRadius + ((0.062 - labelRadius) * (k + 1)) / 5;
      expect(Math.abs(line.radius - even)).toBeLessThan(step);
    });
  });

  it('takes its radii from the format of the side', () => {
    // On a 10" 78 the same band sits elsewhere on the profile than it would on an LP.
    const shellac: SideLayout = {
      format: 'shellac10',
      bands: [{start: 0.12, end: 0.052}],
      durations: [180],
    };
    const {data} = grooveProfile(shellac, 1000);
    const {labelRadius: inner, outerRadius: outer} = FORMATS.shellac10;
    const index = (radius: number) => Math.round(((radius - inner) / (outer - inner)) * 999);
    expect(data[index(0.119)]).toBeGreaterThan(150);
    expect(data[index(0.121)]).toBeLessThan(100);
    expect(data[index(0.053)]).toBeGreaterThan(150);
    expect(data[index(0.051)]).toBeLessThan(100);
  });

  it('gives the same profile for the same input', () => {
    expect(grooveProfile(layout).data).toEqual(grooveProfile(layout).data);
  });

  it('is all smooth on a side with no bands', () => {
    const {data} = grooveProfile({format: 'lp12', bands: [], durations: []});
    expect(new Set(data)).toEqual(new Set([40]));
  });
});
