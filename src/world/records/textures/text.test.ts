import {describe, expect, it} from 'vitest';
import {fakeCtx} from './testing/fakeCtx';
import {
  contrastOn,
  drawFitted,
  ellipsise,
  fitLines,
  fitText,
  formatDuration,
  hash,
  isWhole,
  prng,
  shade,
  spacedLetters,
  wrapLines,
} from './text';

const sans = (size: number) => `${size}px sans-serif`;

/** A context set to 10 px, where every character is 5.5 wide. */
function at10px() {
  const fake = fakeCtx();
  fake.ctx.font = sans(10);
  return fake;
}

describe('contrastOn', () => {
  it('picks dark text on a light colour', () => {
    expect(contrastOn('#f3ecdd')).toBe('#111111');
  });

  it('picks light text on a dark colour', () => {
    expect(contrastOn('#15131c')).toBe('#f7f3ea');
  });

  it('judges by how bright a colour looks, not by its numbers', () => {
    expect(contrastOn('#00ff00')).toBe('#111111');
    expect(contrastOn('#0000ff')).toBe('#f7f3ea');
  });
});

describe('shade', () => {
  it('darkens towards black', () => {
    expect(shade('#806040', -0.5)).toBe('#403020');
  });

  it('lightens towards white', () => {
    expect(shade('#806040', 0.5)).toBe('#c0b0a0');
  });

  it('clamps the amount to -1..1', () => {
    expect(shade('#806040', -3)).toBe('#000000');
    expect(shade('#806040', 3)).toBe('#ffffff');
  });

  it('reads the three digit form', () => {
    expect(shade('#fff', -0.5)).toBe('#808080');
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [59.6, '1:00'],
    [320.4, '5:20'],
    [3600, '60:00'],
  ])('writes %s seconds as %s', (seconds, written) => {
    expect(formatDuration(seconds)).toBe(written);
  });
});

describe('hash and prng', () => {
  it('is 32-bit FNV-1a', () => {
    expect(hash('')).toBe(0x811c9dc5);
    expect(hash('a')).toBe(0xe40c292c);
    expect(hash('foobar')).toBe(0xbf9cf968);
  });

  it('gives the same sequence for the same seed and another for another', () => {
    const take = (seed: number) => Array.from({length: 5}, prng(seed));
    expect(take(7)).toEqual(take(7));
    expect(take(7)).not.toEqual(take(8));
  });

  it('stays within 0 and 1', () => {
    for (const value of Array.from({length: 200}, prng(42))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('fitText', () => {
  it('returns the largest whole size that fits', () => {
    // 10 characters are 5.5 × size wide: size 20 needs 110, size 21 needs 115.5.
    expect(fitText(fakeCtx().ctx, 'abcdefghij', 111, 40, 8, sans)).toBe(20);
    expect(fitText(fakeCtx().ctx, 'abcdefghij', 109, 40.9, 8, sans)).toBe(19);
  });

  it('never goes over the largest size', () => {
    expect(fitText(fakeCtx().ctx, 'a', 1000, 40, 8, sans)).toBe(40);
  });

  it('returns the smallest size when nothing fits, and leaves the font set to it', () => {
    const {ctx} = fakeCtx();
    expect(fitText(ctx, 'abcdefghij', 10, 40, 8, sans)).toBe(8);
    expect(ctx.font).toBe(sans(8));
  });
});

describe('drawFitted', () => {
  it('writes the text at the size that fits, cut if even the smallest is too wide', () => {
    const {ctx, named} = fakeCtx();
    drawFitted(ctx, 'abcdefghij', 1, 2, 111, 40, 8, sans);
    drawFitted(ctx, 'abcdefghij', 3, 4, 34, 40, 8, sans);
    expect(named('fillText').map((call) => [call.args, call.font])).toEqual([
      [['abcdefghij', 1, 2], sans(20)],
      [['abcdef…', 3, 4], sans(8)],
    ]);
  });
});

describe('ellipsise', () => {
  it('leaves a text that fits', () => {
    expect(ellipsise(at10px().ctx, 'short', 100)).toBe('short');
  });

  it('cuts a text that does not fit and ends it in an ellipsis', () => {
    // 60 holds 10 characters.
    expect(ellipsise(at10px().ctx, 'a very long title', 60)).toBe('a very lo…');
  });
});

describe('wrapLines', () => {
  it('fills each line before starting the next', () => {
    expect(wrapLines(at10px().ctx, 'aaa bbb ccc ddd', 40, 4)).toEqual(['aaa bbb', 'ccc ddd']);
  });

  it('ends the last allowed line in an ellipsis that still fits', () => {
    const {ctx} = at10px();
    const lines = wrapLines(ctx, 'aaa bbb ccc ddd eee fff', 40, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/…$/);
    expect(ctx.measureText(lines[1]!).width).toBeLessThanOrEqual(40);
  });

  it('cuts a single word wider than the line', () => {
    expect(wrapLines(at10px().ctx, 'abcdefghijklmnop', 40, 2)).toEqual(['abcdef…']);
  });
});

describe('fitLines', () => {
  it('takes the largest size at which the text needs no cutting', () => {
    // Two lines of 7 characters in 77 wide: 77 / (7 × 0.55) = 20.
    expect(fitLines(fakeCtx().ctx, 'aaa bbb ccc ddd', 77, 2, 40, 8, sans)).toEqual({
      size: 20,
      lines: ['aaa bbb', 'ccc ddd'],
    });
  });

  it('cuts at the smallest size when nothing else fits', () => {
    const {size, lines} = fitLines(fakeCtx().ctx, 'aaa bbb ccc ddd eee', 30, 1, 40, 10, sans);
    expect(size).toBe(10);
    expect(lines).toEqual(['aaa…']);
  });
});

describe('spacedLetters', () => {
  it('places the middle of each letter, with tracking between them', () => {
    // At 10 px a letter is 5.5 wide and the tracking 0.2 × 10 = 2.
    const spaced = spacedLetters(fakeCtx().ctx, 'abc', 1000, 10, 4, 0.2, sans);
    expect(spaced.width).toBeCloseTo(20.5);
    expect(spaced.letters.map((letter) => letter.char)).toEqual(['a', 'b', 'c']);
    expect(spaced.letters.map((letter) => letter.x)).toEqual([2.75, 10.25, 17.75]);
  });

  it('shrinks the type until the spaced text fits', () => {
    const spaced = spacedLetters(fakeCtx().ctx, 'abc', 21, 40, 4, 0.2, sans);
    expect(spaced.size).toBe(10);
  });

  it('drops letters for an ellipsis when the smallest size is still too wide', () => {
    const spaced = spacedLetters(fakeCtx().ctx, 'abcdefghij', 21, 40, 10, 0.2, sans);
    expect(spaced.letters.map((letter) => letter.char).join('')).toBe('ab…');
    expect(spaced.width).toBeLessThanOrEqual(21);
  });
});

describe('isWhole', () => {
  it('says the lines are the whole text, however it was spaced', () => {
    expect(isWhole(['one two', 'three'], '  one  two three ')).toBe(true);
  });

  it('says so of no lines that had to be cut', () => {
    expect(isWhole(['one two', 'thr…'], 'one two three')).toBe(false);
  });
});
