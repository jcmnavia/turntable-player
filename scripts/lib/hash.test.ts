import {describe, expect, it} from 'vitest';
import {hash} from './hash';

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
