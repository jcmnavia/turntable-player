import {describe, expect, it} from 'vitest';
import {initialDust} from '../sim/dust';
import {DEFAULTS, dustOf, loadSaved, save, setDust} from './storage';

function memory(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

const DAY = 86_400_000;

describe('storage', () => {
  it('starts from the defaults', () => {
    expect(loadSaved(memory())).toEqual(DEFAULTS);
  });

  it('reads back what was saved', () => {
    const storage = memory();
    const saved = {
      ...loadSaved(storage),
      stylus: 'sp78' as const,
      volume: 0.4,
      look: 'night' as const,
    };
    save(storage, saved);
    expect(loadSaved(storage)).toEqual(saved);
  });

  it('ignores what it cannot read, and repairs single bad values', () => {
    expect(loadSaved(memory({'turntable:v1': 'not json'}))).toEqual(DEFAULTS);
    const odd = JSON.stringify({stylus: 'banana', volume: 7, look: 'studio', dust: 'no'});
    expect(loadSaved(memory({'turntable:v1': odd}))).toEqual(DEFAULTS);
  });

  it('survives a browser that refuses storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadSaved(blocked)).toEqual(DEFAULTS);
    expect(() => save(blocked, DEFAULTS)).not.toThrow();
  });

  it('gives a record its own dust the first time, then what was left plus what settled since', () => {
    const saved = loadSaved(memory());
    expect(dustOf(saved, 'kind-of-blue:0', 0)).toBe(initialDust('kind-of-blue:0'));
    setDust(saved, 'kind-of-blue:0', 0.1, 0);
    expect(dustOf(saved, 'kind-of-blue:0', 0)).toBeCloseTo(0.1, 9);
    expect(dustOf(saved, 'kind-of-blue:0', 10 * DAY)).toBeCloseTo(0.2, 9);
    expect(dustOf(saved, 'kind-of-blue:1', 0)).toBe(initialDust('kind-of-blue:1'));
  });
});
