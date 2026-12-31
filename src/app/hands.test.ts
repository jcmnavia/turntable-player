import {describe, expect, it, vi} from 'vitest';
import {createHands} from './hands';

/** A task that finishes when told to. */
function task(log: string[], name: string): {run: () => Promise<void>; finish: () => void} {
  let finish = (): void => {};
  return {
    run: () =>
      new Promise<void>((resolve) => {
        log.push(`start ${name}`);
        finish = () => {
          log.push(`end ${name}`);
          resolve();
        };
      }),
    finish: () => finish(),
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('hands', () => {
  it('does one thing at a time, in order', async () => {
    const log: string[] = [];
    const hands = createHands();
    const a = task(log, 'a');
    const b = task(log, 'b');
    hands.run(a.run);
    hands.run(b.run);
    await settle();
    expect(log).toEqual(['start a']);
    a.finish();
    await settle();
    expect(log).toEqual(['start a', 'end a', 'start b']);
    b.finish();
    await settle();
    expect(hands.busy).toBe(false);
  });

  it('keeps only the latest request that is waiting', async () => {
    const log: string[] = [];
    const hands = createHands();
    const a = task(log, 'a');
    const b = task(log, 'b');
    const c = task(log, 'c');
    hands.run(a.run);
    hands.run(b.run);
    hands.run(c.run);
    a.finish();
    await settle();
    expect(log).toEqual(['start a', 'end a', 'start c']);
  });

  it('says when it becomes busy and free', async () => {
    const changes: boolean[] = [];
    const hands = createHands((busy) => changes.push(busy));
    const a = task([], 'a');
    hands.run(a.run);
    await settle();
    expect(hands.busy).toBe(true);
    a.finish();
    await settle();
    expect(changes).toEqual([true, false]);
  });

  it('carries on after a task that throws', async () => {
    const log: string[] = [];
    const complain = vi.fn();
    const hands = createHands(undefined, complain);
    const b = task(log, 'b');
    hands.run(() => Promise.reject(new Error('dropped it')));
    hands.run(b.run);
    await settle();
    expect(complain).toHaveBeenCalledOnce();
    expect(log).toEqual(['start b']);
  });
});
