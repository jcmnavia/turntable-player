import {afterEach, describe, expect, it, vi} from 'vitest';
import type {SourceEvent, SourceTrack, Transport} from '../types';
import {createHouseSource} from './house';

const IDLE: Transport = {
  engaged: false,
  playing: false,
  buffering: false,
  track: 0,
  fraction: 0,
  time: 0,
  duration: 0,
};

/** Track 0 is mono, 4 s at 1000 Hz; track 1 is stereo, 2 s at 500 Hz. */
const FILES: Record<string, {sampleRate: number; data: Float32Array[]}> = {
  'a.m4a': {sampleRate: 1000, data: [new Float32Array(4001).fill(0.25)]},
  'b.m4a': {
    sampleRate: 500,
    data: [new Float32Array(1001).fill(0.5), new Float32Array(1001).fill(-0.5)],
  },
  'c.m4a': {sampleRate: 100, data: [new Float32Array(701).fill(0.75)]},
};

const track = (url?: string): SourceTrack => ({title: url ?? 'untitled', duration: 1, url});
const SIDE = [track('a.m4a'), track('b.m4a')];

function fakePort() {
  const listeners = new Set<(event: {data: unknown}) => void>();
  let started = false;
  return {
    posted: [] as {message: unknown; transfer: unknown[]}[],
    listeners,
    postMessage(message: unknown, transfer: unknown[] = []) {
      this.posted.push({message, transfer});
    },
    addEventListener(_type: 'message', listener: (event: {data: unknown}) => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: 'message', listener: (event: {data: unknown}) => void) {
      listeners.delete(listener);
    },
    start() {
      started = true;
    },
    /** A message from the worklet. Like a real port, silent until started. */
    emit(data: unknown) {
      if (started) for (const listener of listeners) listener({data});
    },
    messages() {
      return this.posted.map((p) => p.message);
    },
  };
}

function setup({locked = false} = {}) {
  const port = fakePort();
  const rate = {setTargetAtTime: vi.fn()};
  const node = {port, parameters: new Map([['rate', rate]])};
  const downloads = new Map<ArrayBuffer, string>();
  const context = {
    currentTime: 12.5,
    async decodeAudioData(data: ArrayBuffer) {
      const file = FILES[downloads.get(data)!];
      return {
        length: file.data[0].length,
        sampleRate: file.sampleRate,
        numberOfChannels: file.data.length,
        getChannelData: (channel: number) => file.data[channel],
      };
    },
  };
  const download = (url: string) => {
    const data = new ArrayBuffer(1);
    downloads.set(data, url);
    return data;
  };
  const fetchAudio = vi.fn(async (url: string) => download(url));
  const state = {locked};
  const source = createHouseSource({
    getContext: () => (state.locked ? null : (context as unknown as AudioContext)),
    getNode: () => (state.locked ? null : (node as unknown as AudioWorkletNode)),
    fetchAudio,
  });
  const events: SourceEvent[] = [];
  const unsubscribe = source.subscribe((event) => events.push(event));
  return {source, port, rate, node, context, fetchAudio, download, state, events, unsubscribe};
}

async function loaded() {
  const fakes = setup();
  await fakes.source.load(SIDE);
  fakes.port.posted.length = 0;
  return fakes;
}

/** Holds every download back until the test lets it go. */
function held(fakes: ReturnType<typeof setup>) {
  const waiting = new Map<string, () => void>();
  fakes.fetchAudio.mockImplementation(
    (url) =>
      new Promise((resolve) => {
        waiting.set(url, () => resolve(fakes.download(url)));
      }),
  );
  return {waiting, release: (url: string) => waiting.get(url)!()};
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createHouseSource', () => {
  it('is the unsealed house source, idle to begin with', () => {
    const {source} = setup();
    expect(source.kind).toBe('house');
    expect(source.sealed).toBe(false);
    expect(source.getTransport()).toEqual(IDLE);
  });
});

describe('load', () => {
  it('rejects while audio is locked', async () => {
    const {source, fetchAudio} = setup({locked: true});
    await expect(source.load(SIDE)).rejects.toThrow(new Error('audio is locked'));
    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it('rejects a track without a file, before touching anything', async () => {
    const {source, port, fetchAudio} = setup();
    await expect(source.load([track('a.m4a'), track()])).rejects.toThrow(
      new Error('track has no url'),
    );
    expect(port.posted).toEqual([]);
    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it('clears the worklet, then hands it a transferred copy of every track', async () => {
    const {source, port} = setup();
    await source.load(SIDE);
    expect(port.messages()).toEqual([
      {type: 'clear'},
      {type: 'load', track: 0, channels: FILES['a.m4a'].data, sampleRate: 1000},
      {type: 'load', track: 1, channels: FILES['b.m4a'].data, sampleRate: 500},
    ]);
    const sent = port.posted[2] as {message: {channels: Float32Array[]}; transfer: unknown[]};
    expect(sent.message.channels[0]).not.toBe(FILES['b.m4a'].data[0]);
    expect(sent.transfer).toHaveLength(2);
    expect(sent.transfer[0]).toBe(sent.message.channels[0].buffer);
    expect(sent.transfer[1]).toBe(sent.message.channels[1].buffer);
  });

  it('downloads every track at the same time', async () => {
    const fakes = setup();
    const downloads = held(fakes);
    const pending = fakes.source.load(SIDE);
    expect([...downloads.waiting.keys()]).toEqual(['a.m4a', 'b.m4a']);
    downloads.release('b.m4a');
    downloads.release('a.m4a');
    await pending;
    expect(fakes.port.posted).toHaveLength(3);
  });

  it('fetches the url when no other way is given', async () => {
    const fakes = setup();
    const data = fakes.download('a.m4a');
    const fetch = vi.fn(async () => ({arrayBuffer: async () => data}));
    vi.stubGlobal('fetch', fetch);
    const source = createHouseSource({
      getContext: () => fakes.context as unknown as AudioContext,
      getNode: () => fakes.node as unknown as AudioWorkletNode,
    });
    await source.load([track('a.m4a')]);
    expect(fetch).toHaveBeenCalledWith('a.m4a');
    expect(fakes.port.posted).toHaveLength(2);
  });

  it('ignores a load that a newer one has overtaken', async () => {
    const fakes = setup();
    const downloads = held(fakes);
    const first = fakes.source.load(SIDE);
    const releaseFirst = [downloads.waiting.get('a.m4a')!, downloads.waiting.get('b.m4a')!];
    const second = fakes.source.load([track('c.m4a')]);
    downloads.release('c.m4a');
    await second;
    releaseFirst.forEach((release) => release());
    await first;
    expect(fakes.port.messages()).toEqual([
      {type: 'clear'},
      {type: 'clear'},
      {type: 'load', track: 0, channels: FILES['c.m4a'].data, sampleRate: 100},
    ]);
    fakes.source.engage({track: 0, fraction: 0});
    expect(fakes.source.getTransport().duration).toBeCloseTo(7.01, 9);
  });

  it('forgets the needle of the side it replaces', async () => {
    const {source} = await loaded();
    source.engage({track: 1, fraction: 0.5});
    await source.load(SIDE);
    expect(source.getTransport()).toEqual(IDLE);
  });
});

describe('engage and disengage', () => {
  it('does nothing before a load has succeeded', async () => {
    const fakes = setup();
    fakes.source.engage({track: 0, fraction: 0.5});
    const downloads = held(fakes);
    void fakes.source.load(SIDE);
    fakes.source.engage({track: 0, fraction: 0.5});
    expect(downloads.waiting.size).toBe(2);
    expect(fakes.port.messages()).toEqual([{type: 'clear'}]);
    expect(fakes.source.getTransport()).toEqual(IDLE);
  });

  it('does nothing while another side is still loading', async () => {
    const fakes = await loaded();
    held(fakes);
    void fakes.source.load(SIDE);
    fakes.source.engage({track: 0, fraction: 0.5});
    expect(fakes.port.messages()).toEqual([{type: 'clear'}]);
    expect(fakes.source.getTransport()).toEqual(IDLE);
  });

  it('does nothing for a track the side does not have', async () => {
    const {source, port} = await loaded();
    source.engage({track: 2, fraction: 0});
    expect(port.posted).toEqual([]);
    expect(source.getTransport()).toEqual(IDLE);
  });

  it('puts the needle down at the point asked for', async () => {
    const {source, port} = await loaded();
    source.engage({track: 1, fraction: 0.25});
    expect(port.messages()).toEqual([{type: 'engage', track: 1, fraction: 0.25, seq: 1}]);
    expect(source.getTransport()).toEqual({
      ...IDLE,
      engaged: true,
      track: 1,
      fraction: 0.25,
      time: 0.5,
      duration: 2.002,
    });
  });

  it('lifts the needle', async () => {
    const {source, port} = await loaded();
    source.setRate(1);
    source.engage({track: 1, fraction: 0.25});
    port.posted.length = 0;
    source.disengage();
    expect(port.messages()).toEqual([{type: 'disengage'}]);
    expect(source.getTransport()).toMatchObject({engaged: false, playing: false});
  });
});

describe('setRate', () => {
  it('glides the worklet towards the new speed', async () => {
    const {source, rate} = await loaded();
    source.setRate(-1.5);
    expect(rate.setTargetAtTime).toHaveBeenCalledWith(-1.5, 12.5, 0.008);
  });

  it.each([
    [1, true],
    [-1, true],
    [0.03, true],
    [0.02, false],
    [-0.01, false],
    [0, false],
  ])('at rate %f counts as playing: %s', async (speed, playing) => {
    const {source} = await loaded();
    source.engage({track: 0, fraction: 0});
    source.setRate(5);
    source.setRate(speed);
    expect(source.getTransport().playing).toBe(playing);
  });

  it('is not playing while the needle is up', async () => {
    const {source} = await loaded();
    source.setRate(1);
    expect(source.getTransport().playing).toBe(false);
  });

  it('remembers a speed set before the needle lands, even while locked', async () => {
    const fakes = setup({locked: true});
    fakes.source.setRate(1);
    fakes.state.locked = false;
    await fakes.source.load(SIDE);
    fakes.source.engage({track: 0, fraction: 0});
    expect(fakes.source.getTransport().playing).toBe(true);
  });
});

describe('what the worklet reports', () => {
  it('turns a position into the transport and announces it', async () => {
    const {source, port, events} = await loaded();
    source.setRate(1);
    source.engage({track: 1, fraction: 0});
    port.emit({type: 'position', track: 1, frame: 250, frames: 1001, seq: 1});
    const transport = {
      engaged: true,
      playing: true,
      buffering: false,
      track: 1,
      fraction: 0.25,
      time: 0.5,
      duration: 2.002,
    };
    expect(source.getTransport()).toEqual(transport);
    expect(events).toEqual([{type: 'transport', transport}]);
  });

  it('ignores positions of another track, or with the needle up', async () => {
    const {source, port, events} = await loaded();
    source.engage({track: 1, fraction: 0.5});
    port.emit({type: 'position', track: 0, frame: 100, frames: 4001, seq: 1});
    expect(source.getTransport()).toMatchObject({track: 1, fraction: 0.5});
    source.disengage();
    port.emit({type: 'position', track: 1, frame: 900, frames: 1001, seq: 1});
    expect(source.getTransport()).toMatchObject({engaged: false, fraction: 0.5});
    expect(events).toEqual([]);
  });

  it('announces the end of the engaged track and lifts the needle', async () => {
    const {source, port, events} = await loaded();
    source.setRate(1);
    source.engage({track: 1, fraction: 0.5});
    port.emit({type: 'ended', track: 1, seq: 1});
    expect(events).toEqual([{type: 'ended', track: 1}]);
    expect(source.getTransport()).toMatchObject({engaged: false, playing: false});
  });

  it('ignores a report that was on its way when the needle went down again', async () => {
    const {source, port, events} = await loaded();
    source.setRate(1);
    source.engage({track: 1, fraction: 1});
    source.engage({track: 1, fraction: 0});
    port.emit({type: 'position', track: 1, frame: 1000, frames: 1001, seq: 1});
    port.emit({type: 'ended', track: 1, seq: 1});
    expect(source.getTransport()).toMatchObject({engaged: true, fraction: 0});
    expect(events).toEqual([]);
    port.emit({type: 'position', track: 1, frame: 100, frames: 1001, seq: 2});
    expect(source.getTransport().fraction).toBeCloseTo(0.1, 6);
  });

  it('ignores the end of a track that is not the engaged one', async () => {
    const {source, port, events} = await loaded();
    source.engage({track: 1, fraction: 0.5});
    port.emit({type: 'ended', track: 0, seq: 1});
    expect(source.getTransport().engaged).toBe(true);
    expect(events).toEqual([]);
  });

  it('lets a listener start the next track as soon as one ends', async () => {
    const {source, port} = await loaded();
    source.subscribe((event) => {
      if (event.type === 'ended') source.engage({track: 1, fraction: 0});
    });
    source.engage({track: 0, fraction: 0.9});
    port.emit({type: 'ended', track: 0, seq: 1});
    expect(source.getTransport()).toMatchObject({engaged: true, track: 1});
  });

  it('stops telling a listener that unsubscribed', async () => {
    const {source, port, events, unsubscribe} = await loaded();
    const other = vi.fn();
    source.subscribe(other);
    source.engage({track: 0, fraction: 0});
    unsubscribe();
    port.emit({type: 'position', track: 0, frame: 1, frames: 4001, seq: 1});
    expect(events).toEqual([]);
    expect(other).toHaveBeenCalledTimes(1);
  });
});

describe('dispose', () => {
  it('lets go of the port and every listener, and empties the worklet', async () => {
    const {source, port, events} = await loaded();
    source.engage({track: 0, fraction: 0});
    port.posted.length = 0;
    expect(port.listeners.size).toBe(1);
    const [listener] = port.listeners;
    source.dispose();
    expect(port.listeners.size).toBe(0);
    expect(port.messages()).toEqual([{type: 'clear'}]);
    // A message that was already on its way reaches nobody.
    listener({data: {type: 'ended', track: 0}});
    expect(events).toEqual([]);
    expect(source.getTransport()).toEqual(IDLE);
    // Nor does anything that happens afterwards.
    await source.load(SIDE);
    source.engage({track: 0, fraction: 0});
    port.emit({type: 'ended', track: 0, seq: 1});
    expect(events).toEqual([]);
  });

  it('drops a load that is still downloading', async () => {
    const fakes = setup();
    const downloads = held(fakes);
    const pending = fakes.source.load([track('a.m4a')]);
    fakes.source.dispose();
    downloads.release('a.m4a');
    await pending;
    expect(fakes.port.messages()).toEqual([{type: 'clear'}, {type: 'clear'}]);
  });
});
