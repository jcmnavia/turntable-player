import {SRGBColorSpace, Texture} from 'three/webgpu';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {canvasTexture} from './canvas';
import {CoverLoader, coverTexture} from './covers';

// A real canvas is not to be had here: what is drawn on it is what matters.
vi.mock('./canvas', () => ({canvasTexture: vi.fn(() => new Texture())}));

interface Load {
  url: string;
  succeed: (texture: Texture) => void;
  fail: () => void;
}

/** Lets the loader react to a load that has just succeeded or failed. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A network in the test's hands: every load stays open until the test ends it. */
function fakeNetwork() {
  const loads: Load[] = [];
  const load = (url: string) =>
    new Promise<Texture>((resolve, reject) => {
      loads.push({url, succeed: resolve, fail: () => reject(new Error('CORS'))});
    });
  const latest = (url: string) => {
    const found = loads.findLast((one) => one.url === url);
    if (!found) throw new Error(`${url} was never loaded`);
    return found;
  };
  return {
    load,
    started: () => loads.map((one) => one.url),
    async succeed(url: string, texture = new Texture()) {
      latest(url).succeed(texture);
      await settle();
    },
    async fail(url: string) {
      latest(url).fail();
      await settle();
    },
  };
}

/** A loader on a fake network and a clock that only moves when the test fires a timer. */
function setup(parallel?: number) {
  const network = fakeNetwork();
  const timers: {fn: () => void; ms: number}[] = [];
  const covers = new CoverLoader(parallel, {
    load: network.load,
    setTimeout: (fn, ms) => timers.push({fn, ms}),
  });
  return {covers, network, timers};
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a cover as a texture', () => {
  it('is drawn at one fixed size from the middle square of the image, whatever size it says it is', () => {
    // A JPEG that states a low print resolution: 500 pixels a side, reported as 1500 by 1000.
    const image = {naturalWidth: 1500, naturalHeight: 1000} as HTMLImageElement;
    const drawImage = vi.fn();
    const texture = coverTexture(image);
    expect(canvasTexture).toHaveBeenCalledExactlyOnceWith(512, 512, expect.any(Function));
    vi.mocked(canvasTexture).mock.calls[0]![2]({drawImage} as unknown as CanvasRenderingContext2D);
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(image, 250, 0, 1000, 1000, 0, 0, 512, 512);
    expect(texture).toBe(vi.mocked(canvasTexture).mock.results[0]!.value);
  });
});

describe('CoverLoader', () => {
  it('delivers a cover once, in sRGB and sharp at a slant', async () => {
    const {covers, network} = setup();
    const done = vi.fn();
    const texture = new Texture();

    covers.request('a', 0, done);
    await network.succeed('a', texture);

    expect(done).toHaveBeenCalledExactlyOnceWith(texture);
    expect(texture.colorSpace).toBe(SRGBColorSpace);
    expect(texture.anisotropy).toBe(8);
  });

  it('loads three at once unless told otherwise', () => {
    const {covers, network} = setup();

    for (const url of ['a', 'b', 'c', 'd']) covers.request(url, 0, vi.fn());

    expect(network.started()).toEqual(['a', 'b', 'c']);
  });

  it('never loads more than `parallel` at once, the highest priority first', async () => {
    const {covers, network} = setup(2);

    covers.request('first', 0, vi.fn());
    covers.request('second', 0, vi.fn());
    covers.request('low', 1, vi.fn());
    covers.request('high', 3, vi.fn());
    covers.request('middle', 2, vi.fn());
    expect(network.started()).toEqual(['first', 'second']);

    await network.succeed('first');
    expect(network.started()).toEqual(['first', 'second', 'high']);

    await network.succeed('second');
    expect(network.started()).toEqual(['first', 'second', 'high', 'middle']);
  });

  it('tries a failed cover again after 4 seconds, its place free in the meantime', async () => {
    const {covers, network, timers} = setup(1);
    const done = vi.fn();
    const texture = new Texture();
    covers.request('a', 0, done);
    covers.request('b', 0, vi.fn());

    await network.fail('a');
    expect(network.started()).toEqual(['a', 'b']);
    expect(timers.map((timer) => timer.ms)).toEqual([4000]);

    await network.succeed('b');
    expect(network.started()).toEqual(['a', 'b']);

    timers[0]!.fn();
    expect(network.started()).toEqual(['a', 'b', 'a']);

    await network.succeed('a', texture);
    expect(done).toHaveBeenCalledExactlyOnceWith(texture);
  });

  it('puts a retry back in the queue with its priority, to wait for a free place', async () => {
    const {covers, network, timers} = setup(1);
    covers.request('a', 5, vi.fn());
    covers.request('b', 0, vi.fn());
    await network.fail('a');
    covers.request('c', 1, vi.fn());

    timers[0]!.fn();
    expect(network.started()).toEqual(['a', 'b']);

    await network.succeed('b');
    expect(network.started()).toEqual(['a', 'b', 'a']);
  });

  it('gives up for good after the second failure', async () => {
    const {covers, network, timers} = setup();
    const done = vi.fn();
    covers.request('a', 0, done);

    await network.fail('a');
    timers[0]!.fn();
    await network.fail('a');

    expect(timers).toHaveLength(1);
    expect(network.started()).toEqual(['a', 'a']);
    expect(done).not.toHaveBeenCalled();
  });

  it('ignores a second request for a URL: while it loads, waits to retry or has failed', async () => {
    const {covers, network, timers} = setup();
    const again = vi.fn();
    covers.request('a', 0, vi.fn());

    covers.request('a', 0, again);
    expect(network.started()).toEqual(['a']);

    await network.fail('a');
    covers.request('a', 0, again);
    expect(network.started()).toEqual(['a']);

    timers[0]!.fn();
    await network.fail('a');
    covers.request('a', 0, again);
    expect(network.started()).toEqual(['a', 'a']);
    expect(again).not.toHaveBeenCalled();
  });

  it('lets `hurry` raise the priority a resting cover comes back with', async () => {
    const {covers, network, timers} = setup(1);
    covers.request('a', 1, vi.fn());
    covers.request('b', 2, vi.fn());
    await network.fail('a');
    covers.request('c', 5, vi.fn());

    covers.hurry('a', 9);
    timers[0]!.fn();
    await network.succeed('b');

    expect(network.started()).toEqual(['a', 'b', 'a']);
  });

  it('lets `hurry` move a waiting cover up the queue, and never down', async () => {
    const {covers, network} = setup(1);
    covers.request('a', 0, vi.fn());
    covers.request('b', 1, vi.fn());
    covers.request('c', 2, vi.fn());

    covers.hurry('b', 5);
    covers.hurry('c', 0);
    await network.succeed('a');
    expect(network.started()).toEqual(['a', 'b']);

    await network.succeed('b');
    expect(network.started()).toEqual(['a', 'b', 'c']);
  });

  it('makes a retried cover wait behind one that is wanted more', async () => {
    const {covers, network, timers} = setup(1);
    covers.request('a', 1, vi.fn());
    covers.request('b', 0, vi.fn());
    await network.fail('a');
    covers.request('c', 5, vi.fn());

    timers[0]!.fn();
    await network.succeed('b');
    expect(network.started()).toEqual(['a', 'b', 'c']);

    await network.succeed('c');
    expect(network.started()).toEqual(['a', 'b', 'c', 'a']);
  });

  it('delivers a retried cover to the one who asked first, not to one who asked meanwhile', async () => {
    const {covers, network, timers} = setup();
    const first = vi.fn();
    const meanwhile = vi.fn();
    const texture = new Texture();
    covers.request('a', 0, first);

    await network.fail('a');
    covers.request('a', 0, meanwhile);
    timers[0]!.fn();
    await network.succeed('a', texture);

    expect(first).toHaveBeenCalledExactlyOnceWith(texture);
    expect(meanwhile).not.toHaveBeenCalled();
  });

  it('calls the timer it is given as a plain function, as a browser insists for its own', async () => {
    const network = fakeNetwork();
    const receivers: unknown[] = [];
    function timer(this: unknown): void {
      receivers.push(this);
    }
    const covers = new CoverLoader(1, {load: network.load, setTimeout: timer});
    covers.request('a', 0, vi.fn());

    await network.fail('a');

    expect(receivers).toEqual([undefined]);
  });

  it('does not take an error in `done` for a failed load', async () => {
    const {covers, network, timers} = setup();

    covers.request('a', 0, () => {
      throw new Error('no such material');
    });
    await network.succeed('a');

    expect(timers).toHaveLength(0);
  });

  it('waits on the real clock when it is given none', async () => {
    vi.useFakeTimers({toFake: ['setTimeout']});
    const network = fakeNetwork();
    const covers = new CoverLoader(1, {load: network.load});
    covers.request('a', 0, vi.fn());
    await network.fail('a');

    vi.advanceTimersByTime(3999);
    expect(network.started()).toEqual(['a']);

    vi.advanceTimersByTime(1);
    expect(network.started()).toEqual(['a', 'a']);
  });
});
