import {Object3D} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import {ease, pose, Tweens, type FrameSource} from './tween';

/** A frame loop driven by hand. */
function clock(): {frames: FrameSource; tick(dt: number): void; listeners: number} {
  const callbacks = new Set<(dt: number) => void>();
  return {
    frames: (callback) => {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
    tick: (dt) => {
      for (const callback of [...callbacks]) callback(dt);
    },
    get listeners() {
      return callbacks.size;
    },
  };
}

describe('Tweens', () => {
  it('runs from 0 to 1 over its duration and then lets go of the loop', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    const seen: number[] = [];
    let done = false;
    void tweens.run(1, (t) => seen.push(t), ease.linear).then(() => (done = true));
    loop.tick(0.25);
    loop.tick(0.25);
    expect(seen).toEqual([0.25, 0.5]);
    loop.tick(0.6);
    await Promise.resolve();
    expect(seen.at(-1)).toBe(1);
    expect(done).toBe(true);
    expect(loop.listeners).toBe(0);
  });

  it('jumps to the end when speed is 0', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    tweens.speed = 0;
    let last = -1;
    await tweens.run(3, (t) => (last = t));
    expect(last).toBe(1);
    expect(loop.listeners).toBe(0);
  });

  it('moves an object to a pose, arcing upwards on the way', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    const object = new Object3D();
    const moving = tweens.move(object, pose(1, 0, 0, 0, Math.PI / 2), 1, {
      easing: ease.linear,
      lift: 0.5,
    });
    loop.tick(0.5);
    expect(object.position.x).toBeCloseTo(0.5, 6);
    expect(object.position.y).toBeCloseTo(0.5, 6);
    loop.tick(0.5);
    await moving;
    expect(object.position.x).toBe(1);
    expect(object.position.y).toBeCloseTo(0, 9);
    expect(object.rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it('waits until a condition holds, or gives up after the timeout', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    let ready = false;
    let resolved = 0;
    void tweens.until(() => ready).then(() => resolved++);
    loop.tick(0.1);
    await Promise.resolve();
    expect(resolved).toBe(0);
    ready = true;
    loop.tick(0.1);
    await Promise.resolve();
    expect(resolved).toBe(1);

    void tweens.until(() => false, 1).then(() => resolved++);
    loop.tick(1.1);
    await Promise.resolve();
    expect(resolved).toBe(2);
    expect(loop.listeners).toBe(0);
  });

  it('runs time faster for a motion started while rushed', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    tweens.rush = 6;
    let last = 0;
    let done = false;
    void tweens.run(1, (t) => (last = t), ease.linear).then(() => (done = true));
    loop.tick(1 / 12);
    expect(last).toBeCloseTo(0.5, 6);
    loop.tick(1 / 12);
    await Promise.resolve();
    expect(last).toBe(1);
    expect(done).toBe(true);
    expect(loop.listeners).toBe(0);
  });

  it('hurries the rest of a motion that is under way', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    let done = false;
    void tweens.wait(1).then(() => (done = true));
    loop.tick(0.5);
    tweens.rush = 6;
    loop.tick(0.05);
    await Promise.resolve();
    expect(done).toBe(false);
    // Half a second was left: a twelfth of it now.
    loop.tick(0.04);
    await Promise.resolve();
    expect(done).toBe(true);
  });

  it('hurries its motions but not what waits for the world', async () => {
    const loop = clock();
    const tweens = new Tweens(loop.frames);
    tweens.rush = 6;
    const done: string[] = [];
    void tweens.until(() => false, 2).then(() => done.push('until'));
    void tweens.wait(2).then(() => done.push('wait'));
    loop.tick(1.9);
    await Promise.resolve();
    expect(done).toEqual(['wait']);
    loop.tick(0.2);
    await Promise.resolve();
    expect(done).toEqual(['wait', 'until']);
  });

  it('settles past the target and comes back', () => {
    expect(ease.settle(0)).toBeCloseTo(0, 6);
    expect(ease.settle(1)).toBeCloseTo(1, 6);
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(ease.settle))).toBeGreaterThan(1);
  });
});
