import {afterEach, describe, expect, it, vi} from 'vitest';
import {createSfx} from './sfx';
import {
  createFakeAudioContext,
  type FakeBiquad,
  type FakeBufferSource,
  type FakeGain,
  type FakeOscillator,
  type FakeParam,
  type FakeTarget,
} from './testing/fakeAudioContext';
import type {ClickKind, Sfx} from './types';

const NOW = 10;

function createContext() {
  const context = createFakeAudioContext();
  context.currentTime = NOW;
  return context;
}

type Context = ReturnType<typeof createContext>;

function attach(sfx: ReturnType<typeof createSfx>, context: Context) {
  sfx.attach(context as unknown as AudioContext, context.destination as unknown as AudioNode);
}

function setup() {
  const context = createContext();
  const sfx = createSfx();
  attach(sfx, context);
  const master = context.nodes[0] as FakeGain;
  return {context, sfx, master};
}

function everyCall(sfx: Sfx) {
  sfx.click('button');
  sfx.click('key');
  sfx.click('lever');
  sfx.click('detent');
  sfx.click('switch');
  sfx.thump();
  sfx.motor(0.5);
  sfx.runOutTick();
  sfx.sleeve();
  sfx.coverThud();
  sfx.brush(0.5);
  sfx.tipSnap();
  sfx.setDucked(true);
  sfx.setDucked(false);
}

afterEach(() => {
  vi.restoreAllMocks();
});

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** Automation as `[method, value, seconds after now]`. */
function automation(param: FakeParam) {
  return param.events.map(({method, args}) => [method, args[0], round(args[1]! - NOW)]);
}

const decay = (peak: number, from: number, to: number) => [
  ['setValueAtTime', peak, from],
  ['exponentialRampToValueAtTime', 0.0001, to],
];

function only(targets: FakeTarget[]) {
  expect(targets).toHaveLength(1);
  return targets[0]!;
}

/**
 * Every sound source with its chain to the master: source, filter (noise only), envelope,
 * master. Times are seconds after now.
 */
function voices({context, master}: ReturnType<typeof setup>) {
  return context.nodes
    .filter((node) => node.kind === 'oscillator' || node.kind === 'bufferSource')
    .map((source: FakeOscillator | FakeBufferSource) => {
      let next = only(source.connections) as FakeBiquad | FakeGain;
      let filter: unknown[] | undefined;
      if (next.kind === 'biquad') {
        const {type, frequency, Q} = next;
        const hz = frequency.events.length ? automation(frequency) : frequency.value;
        filter = [type, hz, Q.value];
        next = only(next.connections) as FakeGain;
      }
      expect(next.kind).toBe('gain');
      expect(only(next.connections)).toBe(master);
      const at = {start: round(source.started! - NOW), stop: round(source.stopped! - NOW)};
      const envelope = automation(next.gain);
      if (source.kind === 'bufferSource') {
        expect(source.loop).toBe(false);
        return {source: 'noise', ...at, filter, envelope};
      }
      const {type, frequency} = source;
      const hz = frequency.events.length ? automation(frequency) : frequency.value;
      return {source: type, ...at, hz, filter, envelope};
    });
}

function play(sound: (sfx: Sfx) => void) {
  const deck = setup();
  sound(deck.sfx);
  return voices(deck);
}

const noise = (start: number, stop: number, filter: unknown[], peak: number) => ({
  source: 'noise',
  start,
  stop,
  filter,
  envelope: decay(peak, start, stop),
});

const sine = (start: number, stop: number, hz: number | unknown[], peak: number) => ({
  source: 'sine',
  start,
  stop,
  hz,
  filter: undefined,
  envelope: decay(peak, start, stop),
});

const glide = (from: number, to: number, over: number) => [
  ['setValueAtTime', from, 0],
  ['exponentialRampToValueAtTime', to, over],
];

/** The default Q of a biquad, left alone where the sound does not ask for one. */
const Q = 1;

describe('before attach', () => {
  it('ignores every call', () => {
    expect(() => everyCall(createSfx())).not.toThrow();
  });
});

describe('attach', () => {
  it('connects one master gain to the destination', () => {
    const {context, master} = setup();

    expect(context.nodes).toHaveLength(1);
    expect(master.kind).toBe('gain');
    expect(master.gain.value).toBe(1);
    expect(master.connections).toEqual([context.destination]);
  });
});

describe('noise', () => {
  const sources = (context: Context) =>
    context.nodes.filter((node): node is FakeBufferSource => node.kind === 'bufferSource');

  it('comes from one second of mono white noise shared by every sound', () => {
    const {context, sfx} = setup();
    sfx.click('lever');
    sfx.sleeve();

    const buffers = sources(context).map((source) => source.buffer);
    expect(buffers).toHaveLength(3);
    expect(new Set(buffers).size).toBe(1);
    const buffer = buffers[0]!;
    expect(buffer.numberOfChannels).toBe(1);
    expect(buffer.length).toBe(context.sampleRate);
    expect(buffer.sampleRate).toBe(context.sampleRate);
    const data = buffer.getChannelData(0);
    expect(data.reduce((low, sample) => Math.min(low, sample), 0)).toBeLessThan(-0.9);
    expect(data.reduce((high, sample) => Math.max(high, sample), 0)).toBeGreaterThan(0.9);
    expect(data.every((sample) => Math.abs(sample) <= 1)).toBe(true);
  });

  it('starts at a random place that leaves room for the whole burst', () => {
    const offsetOfSleeve = (random: number) => {
      const {context, sfx} = setup();
      vi.spyOn(Math, 'random').mockReturnValue(random);
      sfx.sleeve();
      vi.restoreAllMocks();
      return sources(context)[0]!.offset;
    };

    expect(offsetOfSleeve(0)).toBe(0);
    expect(offsetOfSleeve(0.5)).toBeCloseTo(0.325, 6);
    expect(offsetOfSleeve(0.999999)).toBeCloseTo(0.65, 5);
  });
});

describe('one-shots', () => {
  const clicks: [ClickKind, object[]][] = [
    ['button', [noise(0, 0.012, ['bandpass', 2200, 1.2], 0.25), sine(0, 0.025, 180, 0.15)]],
    ['key', [noise(0, 0.008, ['bandpass', 3500, 1.5], 0.18)]],
    [
      'lever',
      [noise(0, 0.01, ['bandpass', 1400, 1], 0.2), noise(0.06, 0.07, ['bandpass', 1400, 1], 0.2)],
    ],
    ['detent', [noise(0, 0.005, ['highpass', 4000, Q], 0.1)]],
    ['switch', [noise(0, 0.015, ['bandpass', 1800, 1], 0.3), sine(0, 0.03, 120, 0.2)]],
  ];

  it.each(clicks)('clicks a %s', (kind, expected) => {
    expect(play((sfx) => sfx.click(kind))).toEqual(expected);
  });

  const thump = (strength: number) => [
    sine(0, 0.18, glide(110, 45, 0.12), round(0.5 * strength)),
    noise(0, 0.02, ['lowpass', 800, Q], round(0.2 * strength)),
  ];

  it('thumps the stylus down, at 0.6 strength unless told', () => {
    expect(play((sfx) => sfx.thump())).toEqual(thump(0.6));
  });

  it.each([
    [1, 1],
    [0.5, 0.5],
    [1.7, 1],
    [-1, 0],
  ])('thumps at strength %f as loud as %f', (strength, heard) => {
    expect(play((sfx) => sfx.thump(strength))).toEqual(thump(heard));
  });

  const coverThud = (strength: number) => [
    sine(0, 0.15, glide(85, 50, 0.15), round(0.5 * strength)),
    noise(0, 0.06, ['lowpass', 500, Q], round(0.25 * strength)),
  ];

  it('thuds the cover down, at 0.5 strength unless told', () => {
    expect(play((sfx) => sfx.coverThud())).toEqual(coverThud(0.5));
  });

  it.each([
    [0.8, 0.8],
    [3, 1],
    [-1, 0],
  ])('thuds at strength %f as loud as %f', (strength, heard) => {
    expect(play((sfx) => sfx.coverThud(strength))).toEqual(coverThud(heard));
  });

  it('ticks in the run-out groove', () => {
    expect(play((sfx) => sfx.runOutTick())).toEqual([
      noise(0, 0.006, ['bandpass', 900, 1], 0.25),
      sine(0, 0.04, 70, 0.2),
    ]);
  });

  it('swishes a sleeve, brightening as it goes', () => {
    const rising = [
      ['setValueAtTime', 1200, 0],
      ['linearRampToValueAtTime', 3000, 0.35],
    ];

    expect(play((sfx) => sfx.sleeve())).toEqual([
      {
        source: 'noise',
        start: 0,
        stop: 0.35,
        filter: ['bandpass', rising, 0.8],
        envelope: [
          ['setValueAtTime', 0, 0],
          ['linearRampToValueAtTime', 0.12, 0.08],
          ['linearRampToValueAtTime', 0, 0.35],
        ],
      },
    ]);
  });

  it('snaps a tip in two parts', () => {
    expect(play((sfx) => sfx.tipSnap())).toEqual([
      noise(0, 0.004, ['highpass', 5000, Q], 0.3),
      noise(0.035, 0.041, ['bandpass', 2800, 1.2], 0.2),
    ]);
  });
});

describe('continuous sounds', () => {
  const targets = (param: FakeParam) => param.events.map(({method, args}) => [method, ...args]);
  const gains = (context: Context) =>
    context.nodes.filter((node): node is FakeGain => node.kind === 'gain');

  /** The level gain is the one that feeds the master and is scheduled towards a target. */
  function levelOf({context, master}: ReturnType<typeof setup>) {
    const [level, ...others] = gains(context).filter(
      (node) =>
        node.connections.includes(master) &&
        node.gain.events.some(({method}) => method === 'setTargetAtTime'),
    );
    expect(others).toHaveLength(0);
    return level!;
  }

  it('hums with two sines through a lowpass and a level that starts silent', () => {
    const deck = setup();
    deck.sfx.motor(0.5);

    const level = levelOf(deck);
    expect(level.gain.value).toBe(0);
    expect(targets(level.gain)).toEqual([['setTargetAtTime', 0.5, NOW, 0.05]]);

    const oscillators = deck.context.nodes.filter(
      (node): node is FakeOscillator => node.kind === 'oscillator',
    );
    expect(oscillators).toHaveLength(2);
    const lowpasses = oscillators.map((oscillator, i) => {
      expect(oscillator.type).toBe('sine');
      expect(oscillator.frequency.value).toBe([100, 200][i]);
      expect(oscillator.started).toBe(NOW);
      expect(oscillator.stopped).toBeNull();
      const gain = only(oscillator.connections) as FakeGain;
      expect(gain.gain.value).toBe([0.012, 0.006][i]);
      return only(gain.connections) as FakeBiquad;
    });
    expect(lowpasses[1]).toBe(lowpasses[0]);
    expect(lowpasses[0]!.type).toBe('lowpass');
    expect(lowpasses[0]!.frequency.value).toBe(400);
    expect(only(lowpasses[0]!.connections)).toBe(level);
  });

  it('brushes with looping noise through a bandpass and a level that starts silent', () => {
    const deck = setup();
    deck.sfx.brush(0.5);

    const level = levelOf(deck);
    expect(level.gain.value).toBe(0);
    expect(targets(level.gain)).toEqual([['setTargetAtTime', 0.5, NOW, 0.08]]);

    const [source, ...others] = deck.context.nodes.filter(
      (node): node is FakeBufferSource => node.kind === 'bufferSource',
    );
    expect(others).toHaveLength(0);
    expect(source!.loop).toBe(true);
    expect(source!.buffer!.length).toBe(deck.context.sampleRate);
    expect(source!.started).toBe(NOW);
    expect(source!.stopped).toBeNull();
    const filter = only(source!.connections) as FakeBiquad;
    expect([filter.type, filter.frequency.value, filter.Q.value]).toEqual(['bandpass', 4000, 0.7]);
    const gain = only(filter.connections) as FakeGain;
    expect(gain.gain.value).toBe(0.06);
    expect(only(gain.connections)).toBe(level);
  });

  describe.each([
    ['motor', 0.05],
    ['brush', 0.08],
  ] as const)('%s level', (name, timeConstant) => {
    const to = (level: number) => ['setTargetAtTime', level, NOW, timeConstant];

    it('changes without building the sound again', () => {
      const deck = setup();
      deck.sfx[name](0.5);
      const built = deck.context.nodes.length;
      deck.sfx[name](0.2);
      deck.sfx[name](0);

      expect(deck.context.nodes).toHaveLength(built);
      expect(targets(levelOf(deck).gain)).toEqual([to(0.5), to(0.2), to(0)]);
    });

    it('stays within 0..1', () => {
      const deck = setup();
      deck.sfx[name](3);
      deck.sfx[name](-1);

      expect(targets(levelOf(deck).gain)).toEqual([to(1), to(0)]);
    });

    it('set before attach is applied on attach', () => {
      const context = createContext();
      const sfx = createSfx();
      sfx[name](0.2);
      sfx[name](0.7);
      attach(sfx, context);

      const master = context.nodes[0] as FakeGain;
      expect(targets(levelOf({context, sfx, master}).gain)).toEqual([to(0.7)]);
    });

    it('set back to 0 before attach builds nothing', () => {
      const context = createContext();
      const sfx = createSfx();
      sfx[name](0.7);
      sfx[name](0);
      attach(sfx, context);

      expect(context.nodes).toHaveLength(1);
    });
  });
});

describe('ducking', () => {
  const targets = (param: FakeParam) => param.events.map(({method, args}) => [method, ...args]);
  const to = (level: number) => ['setTargetAtTime', level, NOW, 0.01];

  function oneShots(sfx: Sfx) {
    for (const kind of ['button', 'key', 'lever', 'detent', 'switch'] as const) sfx.click(kind);
    sfx.thump();
    sfx.runOutTick();
    sfx.sleeve();
    sfx.coverThud();
    sfx.tipSnap();
  }

  it('fades the master out and back in', () => {
    const {sfx, master} = setup();
    sfx.setDucked(true);
    expect(targets(master.gain)).toEqual([to(0)]);

    sfx.setDucked(false);
    expect(targets(master.gain)).toEqual([to(0), to(1)]);
  });

  it('does nothing when told what it already knows', () => {
    const {sfx, master} = setup();
    sfx.setDucked(false);
    expect(targets(master.gain)).toEqual([]);

    sfx.setDucked(true);
    sfx.setDucked(true);
    expect(targets(master.gain)).toEqual([to(0)]);
  });

  it('builds no one-shot while ducked, and builds them again after', () => {
    const {context, sfx} = setup();
    sfx.setDucked(true);
    oneShots(sfx);
    expect(context.nodes).toHaveLength(1);

    sfx.setDucked(false);
    sfx.click('key');
    expect(context.nodes.length).toBeGreaterThan(1);
  });

  it('keeps the continuous levels up to date behind the silent master', () => {
    const {context, sfx} = setup();
    sfx.setDucked(true);
    sfx.motor(0.5);
    sfx.brush(0.4);

    const levels = context.nodes
      .filter((node): node is FakeGain => node.kind === 'gain')
      .flatMap((node) => targets(node.gain))
      .map(([, level]) => level);
    expect(levels).toEqual([0, 0.5, 0.4]);
  });

  it('asked for before attach starts silent', () => {
    const context = createContext();
    const sfx = createSfx();
    sfx.setDucked(true);
    attach(sfx, context);
    const master = context.nodes[0] as FakeGain;
    expect(master.gain.value).toBe(0);
    expect(targets(master.gain)).toEqual([]);

    oneShots(sfx);
    expect(context.nodes).toHaveLength(1);

    sfx.setDucked(false);
    expect(targets(master.gain)).toEqual([to(1)]);
  });
});
