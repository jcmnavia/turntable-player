import {describe, expect, it} from 'vitest';
import {slug} from './slug';

describe('slug', () => {
  it('writes an ampersand as "and"', () => {
    expect(slug('Ella Fitzgerald & Louis Armstrong')).toBe('ella-fitzgerald-and-louis-armstrong');
  });

  it('drops apostrophes, straight or curly', () => {
    expect(slug("What's Going On")).toBe('whats-going-on');
    expect(slug('What’s Going On')).toBe('whats-going-on');
  });

  it('strips accents', () => {
    expect(slug('Beyoncé Sigur Rós Mötley Crüe')).toBe('beyonce-sigur-ros-motley-crue');
  });

  it('turns a run of punctuation into one hyphen and trims the ends', () => {
    expect(slug('  ...Sgt. Pepper -- (Remastered)!? ')).toBe('sgt-pepper-remastered');
  });
});
