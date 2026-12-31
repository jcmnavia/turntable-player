import {describe, expect, it} from 'vitest';
import {hash, prng} from './random';

describe('hash', () => {
  // The published test values of 32-bit FNV-1a.
  it.each([
    ['', 0x811c9dc5],
    ['a', 0xe40c292c],
    ['foobar', 0xbf9cf968],
  ])('of "%s" is FNV-1a', (text, expected) => {
    expect(hash(text)).toBe(expected);
  });
});

describe('prng', () => {
  it('gives the same numbers for the same seed, within 0..1', () => {
    const a = prng(42);
    const b = prng(42);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(new Set(first).size).toBe(3);
  });

  it('gives other numbers for another seed', () => {
    expect(prng(1)()).not.toBe(prng(2)());
  });
});
