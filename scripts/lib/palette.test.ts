import {describe, expect, it} from 'vitest';
import {fallbackPalette, palette} from './palette';

type Rgb = [number, number, number];

const NAVY: Rgb = [20, 30, 60];
const CREAM: Rgb = [230, 220, 200];
const RED: Rgb = [220, 30, 30];

/** A picture as RGB triples: so many pixels of each colour, in the order given. */
function picture(...areas: [number, Rgb][]): Uint8Array {
  return Uint8Array.from(areas.flatMap(([count, rgb]) => Array<Rgb>(count).fill(rgb).flat()));
}

describe('palette', () => {
  it('returns the main colour, the second and the saturated third', () => {
    expect(palette(picture([200, CREAM], [700, NAVY], [100, RED]))).toEqual([
      '#141e3c',
      '#e6dcc8',
      '#dc1e1e',
    ]);
  });

  it('averages the pixels that fall in the same bucket', () => {
    const [dominant] = palette(picture([1, [16, 16, 16]], [1, [30, 30, 30]]));
    expect(dominant).toBe('#171717');
  });

  it('takes as second colour the one furthest from the main one, not the next most common', () => {
    const plum: Rgb = [120, 40, 60];
    expect(palette(picture([600, NAVY], [300, plum], [100, CREAM]))).toEqual([
      '#141e3c',
      '#e6dcc8',
      '#78283c',
    ]);
  });

  it('does not take a second colour from under 3 % of the picture', () => {
    expect(palette(picture([960, NAVY], [20, CREAM], [20, RED]))).toEqual([
      '#141e3c',
      '#0d1427',
      '#dc1e1e',
    ]);
  });

  it('darkens the main colour when no other is far from it', () => {
    const [, secondary] = palette(picture([70, [100, 100, 100]], [30, [130, 130, 100]]));
    expect(secondary).toBe('#414141');
  });

  it('gives a single dark colour a darker second and a light accent', () => {
    expect(palette(picture([1024, [40, 60, 100]]))).toEqual(['#283c64', '#1a2741', '#f1ece2']);
  });

  it('gives a single light colour a darker second and a dark accent', () => {
    expect(palette(picture([1024, [220, 210, 200]]))).toEqual(['#dcd2c8', '#8f8982', '#1b1820']);
  });

  it('judges dark by relative luminance, so a mid grey gets the light accent', () => {
    const [, , accent] = palette(picture([10, [150, 150, 150]]));
    expect(accent).toBe('#f1ece2');
  });

  it('does not take an accent from under 1 % of the picture', () => {
    const [, , accent] = palette(picture([995, NAVY], [5, RED]));
    expect(accent).toBe('#f1ece2');
  });

  it('prefers a saturated mid tone to a fully saturated very dark one', () => {
    const darkRed: Rgb = [90, 0, 0];
    const rose: Rgb = [180, 70, 70];
    const [, , accent] = palette(
      picture([600, [230, 230, 230]], [200, [0, 0, 60]], [100, darkRed], [100, rose]),
    );
    expect(accent).toBe('#b44646');
  });

  it('keeps the accent apart from both the main and the second colour', () => {
    const nearMain: Rgb = [60, 0, 0];
    const nearSecond: Rgb = [255, 240, 200];
    const muted: Rgb = [120, 100, 90];
    expect(
      palette(
        picture(
          [600, [20, 20, 20]],
          [200, [250, 250, 250]],
          [50, nearMain],
          [50, nearSecond],
          [100, muted],
        ),
      ),
    ).toEqual(['#141414', '#fafafa', '#78645a']);
  });
});

describe('fallbackPalette', () => {
  it('makes its colours from the hash of the id', () => {
    // hash('a') % 360 is 340: hsl(340, 45%, 30%), then hsl(130, 55%, 55%).
    expect(fallbackPalette('a')).toEqual(['#6f2a41', '#4dcb62', '#f1ece2']);
  });

  it('gives the same id the same three hex colours, and another id others', () => {
    const first = fallbackPalette('miles-davis-kind-of-blue');
    expect(fallbackPalette('miles-davis-kind-of-blue')).toEqual(first);
    expect(first).toHaveLength(3);
    for (const colour of first) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(fallbackPalette('daft-punk-discovery')).not.toEqual(first);
  });
});
