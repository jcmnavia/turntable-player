import {describe, expect, it} from 'vitest';
import {accumulate, brushTurns, crackleLevel, initialDust, specks} from './dust';

/** The published 32-bit FNV-1a hashes of two strings. */
const FNV = {a: 0xe40c292c, foobar: 0xbf9cf968};

describe('initialDust', () => {
  const ids = Array.from({length: 50}, (_, i) => `record-${i}`);

  it('comes from the FNV-1a hash of the id', () => {
    expect(initialDust('a')).toBeCloseTo(0.25 + 0.45 * (FNV.a / 2 ** 32), 12);
    expect(initialDust('foobar')).toBeCloseTo(0.25 + 0.45 * (FNV.foobar / 2 ** 32), 12);
  });

  it('is the same every time and differs from record to record', () => {
    expect(ids.map(initialDust)).toEqual(ids.map(initialDust));
    expect(initialDust('record-1')).not.toBe(initialDust('record-2'));
  });

  it('stays between 0.25 and 0.7', () => {
    for (const dust of ids.map(initialDust)) {
      expect(dust).toBeGreaterThanOrEqual(0.25);
      expect(dust).toBeLessThanOrEqual(0.7);
    }
  });
});

describe('accumulate', () => {
  it('adds a hundredth a day', () => {
    expect(accumulate(0.3, 10)).toBeCloseTo(0.4, 12);
  });

  it('never decreases', () => {
    expect(accumulate(0.3, 0)).toBe(0.3);
    expect(accumulate(0.3, -10)).toBe(0.3);
  });

  it('stops at 1', () => {
    expect(accumulate(0.9, 1000)).toBe(1);
  });
});

describe('brushTurns', () => {
  it('leaves 35 % after each turn', () => {
    expect(brushTurns(1, 1)).toBeCloseTo(0.35, 12);
    expect(brushTurns(1, 2)).toBeCloseTo(0.1225, 12);
    expect(brushTurns(0.6, 1)).toBeCloseTo(0.21, 12);
  });

  it('takes part of a turn exponentially', () => {
    expect(brushTurns(1, 0.5)).toBeCloseTo(Math.sqrt(0.35), 12);
  });

  it('never increases', () => {
    expect(brushTurns(0.5, 0)).toBe(0.5);
    expect(brushTurns(0.5, -3)).toBe(0.5);
  });
});

describe('crackleLevel', () => {
  it('keeps a floor of 0.04 on a clean record, times the noise of the tip', () => {
    expect(crackleLevel(0, 1, false)).toBeCloseTo(0.04, 12);
    expect(crackleLevel(0, 0.6, false)).toBeCloseTo(0.04 * 0.6, 12);
  });

  it('grows with dust', () => {
    expect(crackleLevel(0.5, 1, false)).toBeCloseTo(0.34, 12);
    expect(crackleLevel(1, 0.8, false)).toBeCloseTo(0.64 * 0.8, 12);
  });

  it('is 2.5 times louder when the tip does not fit the groove', () => {
    expect(crackleLevel(0.2, 1, true)).toBeCloseTo(2.5 * crackleLevel(0.2, 1, false), 12);
  });

  it('stays within 0 to 1', () => {
    expect(crackleLevel(1, 1, true)).toBe(1);
    expect(crackleLevel(7, 1, false)).toBeCloseTo(0.64, 12);
    expect(crackleLevel(-7, 1, false)).toBeCloseTo(0.04, 12);
    expect(crackleLevel(0.5, -1, false)).toBe(0);
  });
});

describe('specks', () => {
  it('draws radius, angle and rank of each speck from mulberry32', () => {
    // Worked out with a separate copy of mulberry32, seeded with FNV.a.
    const expected = [
      {r: 0.7884704695795258, a: 1.936625203618876, rank: 0.36686075991019607},
      {r: 0.7714507647931134, a: 5.59819357379297, rank: 0.6474109103437513},
    ];
    const drawn = specks('a', 2);
    expect(drawn).toHaveLength(2);
    drawn.forEach((speck, i) => {
      expect(speck.r).toBeCloseTo(expected[i].r, 12);
      expect(speck.a).toBeCloseTo(expected[i].a, 12);
      expect(speck.rank).toBeCloseTo(expected[i].rank, 12);
    });
  });

  it('gives the same specks every time, and others for another record', () => {
    expect(specks('kind-of-blue', 200)).toEqual(specks('kind-of-blue', 200));
    expect(specks('kind-of-blue', 200)).not.toEqual(specks('abbey-road', 200));
  });

  it('gives as many as asked, spread over the whole disc', () => {
    const drawn = specks('kind-of-blue', 500);
    expect(drawn).toHaveLength(500);
    for (const {r, a, rank} of drawn) {
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(2 * Math.PI);
      expect(rank).toBeGreaterThanOrEqual(0);
      expect(rank).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...drawn.map((s) => s.a))).toBeGreaterThan(6);
    // Even over the area, so half of them lie beyond 1 / sqrt(2) of the radius.
    const outerHalf = drawn.filter((s) => s.r > Math.SQRT1_2).length;
    expect(Math.abs(outerHalf / drawn.length - 0.5)).toBeLessThan(0.1);
  });

  it('keeps the specks of a cleaner record among those of a dirtier one', () => {
    const visible = (dust: number) => specks('kind-of-blue', 500).filter((s) => s.rank < dust);
    const clean = visible(0.3);
    const dirty = visible(0.6);
    expect(clean.length).toBeGreaterThan(0);
    expect(dirty.length).toBeGreaterThan(clean.length);
    for (const speck of clean) expect(dirty).toContainEqual(speck);
  });
});
