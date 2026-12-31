// @vitest-environment jsdom
import {describe, expect, it} from 'vitest';
import {createFakeSpotify, type FakeSpotifyOptions} from '../testing/fakeSpotifyApi';
import type {SourceEvent, SourceTrack} from '../types';
import {
  createSpotifySource,
  type SpotifyController,
  type SpotifyOptions,
  type SpotifyPlaybackData,
} from './spotify';

const A = 'spotify:track:a';
const B = 'spotify:track:b';
const TRACKS: SourceTrack[] = [
  {title: 'A', duration: 200, spotifyUri: A},
  {title: 'B', duration: 180, spotifyUri: B},
];

/** A clock that only moves when told to, with the timers that hang off it. */
function manualClock() {
  let time = 0;
  let id = 0;
  const timers = new Map<number, {at: number; fn: () => void}>();
  return {
    now: () => time,
    setTimeout: (fn: () => void, ms: number) => {
      timers.set(++id, {at: time + ms, fn});
      return id;
    },
    clearTimeout: (handle: unknown) => {
      timers.delete(handle as number);
    },
    advance(ms: number) {
      time += ms;
      for (const [key, timer] of [...timers]) {
        if (timer.at > time) continue;
        timers.delete(key);
        timer.fn();
      }
    },
    pending: () => timers.size,
  };
}

/** Lets every settled promise run. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Sends the source an update the fake would not: the real player also reports things late, or
 * before it has started.
 */
function tapUpdates(fake: ReturnType<typeof createFakeSpotify>) {
  let send: (event: {data: SpotifyPlaybackData}) => void = () => {};
  /** While true the source does not get the player's `ready`. */
  const hold = {ready: false};
  const create = fake.api.createController;
  fake.api.createController = (element, options, callback) =>
    create(element, options, (controller) => {
      const add = controller.addListener.bind(controller) as (name: string, fn: unknown) => void;
      controller.addListener = ((name: string, fn: typeof send) => {
        if (name === 'playback_update') send = fn;
        add(name, name === 'ready' ? () => hold.ready || (fn as () => void)() : fn);
      }) as SpotifyController['addListener'];
      callback(controller);
    });
  const update = (data: Partial<SpotifyPlaybackData> = {}) =>
    send({
      data: {
        isPaused: false,
        isBuffering: false,
        duration: 15636,
        position: 3000,
        playingURI: A,
        ...data,
      },
    });
  return {send: update, hold};
}

function setup(fakeOptions: FakeSpotifyOptions = {}, options: SpotifyOptions = {}) {
  const fake = createFakeSpotify(fakeOptions);
  const {send, hold} = tapUpdates(fake);
  const clock = manualClock();
  const source = createSpotifySource({loadApi: async () => fake.api, ...clock, ...options});
  const host = document.createElement('div');
  const events: SourceEvent[] = [];
  source.subscribe((event) => events.push(event));

  /** Moves the clock and the player together. */
  const run = (ms: number) => {
    for (let left = ms; left > 0; left -= 20) {
      const step = Math.min(20, left);
      clock.advance(step);
      fake.advance(step);
    }
  };

  const load = async (tracks: readonly SourceTrack[] = TRACKS) => {
    const loading = source.load(tracks);
    await flush();
    fake.advance(0);
    await loading;
  };

  /** Mounted, loaded and at speed: ready for the needle. */
  const ready = async () => {
    source.mount(host);
    await load();
    source.setRate(1);
  };

  const of = <T extends SourceEvent['type']>(type: T) =>
    events.filter((event): event is Extract<SourceEvent, {type: T}> => event.type === type);
  /** Every event that is not a transport. */
  const signals = () => events.filter((event) => event.type !== 'transport');
  /** The calls made since the last time this was asked. */
  const newCalls = () => fake.calls.splice(0);

  return {fake, send, hold, clock, source, host, events, run, load, ready, of, signals, newCalls};
}

describe('mount and load', () => {
  it('creates the controller in a child div of the host and resolves after ready', async () => {
    const {fake, source, host} = setup();
    const made: unknown[] = [];
    const create = fake.api.createController;
    fake.api.createController = (element, options, callback) => {
      made.push({tag: element.tagName, inHost: element.parentElement === host, ...options});
      create(element, options, callback);
    };
    source.mount(host);

    let resolved = false;
    const loading = source.load(TRACKS).then(() => (resolved = true));
    await flush();
    // The card takes the size of the place the page gives it.
    expect(made).toEqual([{tag: 'DIV', inHost: true, uri: A, width: '100%', height: '100%'}]);
    expect(host.querySelector('iframe')).toHaveProperty('height', '100%');
    expect(host.querySelector('iframe')).toHaveProperty('width', '100%');
    expect(resolved).toBe(false);

    fake.advance(0);
    await loading;
    expect(resolved).toBe(true);
  });

  it('waits for mount', async () => {
    const {fake, source, host} = setup();
    const loading = source.load(TRACKS);
    await flush();
    expect(fake.elements).toHaveLength(0);

    source.mount(host);
    await flush();
    fake.advance(0);
    await loading;
    expect(fake.elements).toHaveLength(1);
  });

  it('keeps one controller and loads the first track of a later side', async () => {
    const {fake, ready, load, newCalls} = setup();
    await ready();
    newCalls();

    await load(TRACKS);
    expect(newCalls()).toEqual([]);

    await load([TRACKS[1]]);
    expect(newCalls()).toEqual([`loadUri ${B} 0`]);
    expect(fake.elements).toHaveLength(1);
  });

  it('rejects a track without a spotifyUri', async () => {
    const {source} = setup();
    await expect(source.load([...TRACKS, {title: 'C', duration: 100}])).rejects.toThrow(
      'track has no spotifyUri',
    );
  });

  it('accepts the same host twice and throws for another', () => {
    const {source, host} = setup();
    source.mount(host);
    expect(() => source.mount(host)).not.toThrow();
    expect(() => source.mount(document.createElement('div'))).toThrow();
  });

  it('is a sealed Spotify source that starts silent', () => {
    const {source} = setup();
    expect(source.kind).toBe('spotify');
    expect(source.sealed).toBe(true);
    expect(source.getTransport()).toEqual({
      engaged: false,
      playing: false,
      buffering: false,
      track: 0,
      fraction: 0,
      time: 0,
      duration: 0,
    });
  });
});

describe('engage', () => {
  it('plays at speed and reports the position as a fraction of the clip', async () => {
    const {source, ready, run, of, newCalls} = setup();
    await ready();
    newCalls();

    source.engage({track: 0, fraction: 0});
    expect(newCalls()).toEqual(['play']);
    run(40);
    expect(source.getTransport()).toMatchObject({buffering: true, playing: false});
    run(2700);

    expect(source.getTransport()).toEqual({
      engaged: true,
      playing: true,
      buffering: false,
      track: 0,
      fraction: expect.closeTo(2000 / 15636, 9),
      time: 2,
      duration: 15.636,
    });
    expect(of('transport').at(-1)?.transport).toEqual(source.getTransport());
    expect(newCalls()).toEqual([]);
  });

  it('names the wanted track while the player does not', async () => {
    const {source, ready} = setup();
    await ready();
    source.engage({track: 1, fraction: 0});
    expect(source.getTransport()).toMatchObject({engaged: true, track: 1, fraction: 0});
  });

  it('does nothing before a successful load', () => {
    const {fake, source} = setup();
    source.setRate(1);
    source.engage({track: 0, fraction: 0});
    expect(fake.calls).toEqual([]);
    expect(source.getTransport().engaged).toBe(false);
  });

  it('seeks once to the wanted point when the duration arrives', async () => {
    const {source, ready, run, newCalls} = setup();
    await ready();
    newCalls();

    source.engage({track: 0, fraction: 0.5});
    expect(newCalls()).toEqual(['play']);
    run(3000);
    expect(newCalls()).toEqual(['seek 7.818']);
  });

  it('starts the next track at the wanted point using the clip length it has seen', async () => {
    const {source, ready, run, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(1000);
    newCalls();

    source.engage({track: 1, fraction: 0.5});
    const [load, ...rest] = newCalls();
    const [method, uri, startAt] = load.split(' ');
    expect([method, uri]).toEqual(['loadUri', B]);
    expect(Number(startAt)).toBeCloseTo(7.818, 2);
    expect(rest).toEqual(['play']);
  });

  it('lands halfway through the whole track when signed in', async () => {
    const {source, ready, run} = setup({signedIn: true, fullMs: {[A]: 200_000}});
    await ready();
    source.engage({track: 0, fraction: 0.5});
    run(100);
    expect(source.getTransport()).toMatchObject({time: 100, duration: 200, fraction: 0.5});
  });

  it('seeks and resumes a track it has already played', async () => {
    const {source, ready, run, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.disengage();
    run(2000);
    newCalls();

    source.engage({track: 0, fraction: 0.5});
    expect(newCalls()).toEqual(['seek 7.818', 'resume']);
    run(100);
    expect(source.getTransport()).toMatchObject({engaged: true, time: 7.818});
  });

  it('plays a track under 1 % from its start', async () => {
    const {source, ready, run, newCalls} = setup();
    await ready();
    newCalls();
    source.engage({track: 0, fraction: 0.005});
    run(2000);
    expect(newCalls()).toEqual(['play']);
  });

  it('does not take a short track, or a signed-in one, for a clip', async () => {
    const short = setup({previewMs: 14_000});
    short.source.mount(short.host);
    await short.load(TRACKS.map((track) => ({...track, duration: 30})));
    short.source.setRate(1);
    const full = setup({signedIn: true, fullMs: {[A]: 200_000, [B]: 180_000}});
    await full.ready();

    for (const {source, run, newCalls} of [short, full]) {
      source.engage({track: 0, fraction: 0});
      run(1000);
      newCalls();
      source.engage({track: 1, fraction: 0.5});
      expect(newCalls()).toEqual([`loadUri ${B} 0`, 'play']);
    }
  });

  it('seeks only once the track sounds', async () => {
    const {source, ready, send, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0.5});
    newCalls();
    send({isPaused: true});
    expect(newCalls()).toEqual([]);
    send();
    expect(newCalls()).toEqual(['seek 7.818']);
  });

  // The real player drops a seek on a track it has not sounded yet, or has finished.
  it('loads at the point, rather than seek, a track not yet sounded', async () => {
    const {source, ready, load, run, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(1000);
    source.disengage();
    await load([TRACKS[1], TRACKS[0]]);
    newCalls();

    source.engage({track: 0, fraction: 0.5});
    expect(newCalls()).toEqual([`loadUri ${B} 7.818`, 'play']);
  });

  it('loads at the point, rather than seek, a track that has ended', async () => {
    const {source, ready, run, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(20_000);
    newCalls();

    source.engage({track: 0, fraction: 0.5});
    expect(newCalls()).toEqual([`loadUri ${A} 7.818`, 'play']);
  });
});

// Track A plays 29.7 s without a sign-in and track B only 16.7 s.
describe('a clip length assumed from another track', () => {
  const uneven = {signedIn: true, previewMs: 29_700, fullMs: {[B]: 16_700}};

  async function afterTrackA(fakeOptions: FakeSpotifyOptions = uneven) {
    const context = setup(fakeOptions);
    await context.ready();
    context.source.engage({track: 0, fraction: 0});
    context.run(1000);
    context.newCalls();
    return context;
  }

  /** The calls as their names and numbers, the numbers rounded to a millisecond. */
  const rounded = (calls: string[]) =>
    calls.map((call) => call.replace(/[\d.]+$/, (n) => String(Number(Number(n).toFixed(3)))));

  it('is corrected once, when the track sounds', async () => {
    const {source, run, newCalls} = await afterTrackA();
    source.engage({track: 1, fraction: 0.3});
    expect(rounded(newCalls())).toEqual([`loadUri ${B} 8.91`, 'play']);
    run(3000);
    expect(rounded(newCalls())).toEqual(['seek 5.01']);
  });

  it.each([
    [16_400, 0.5, []],
    [16_600, 0.5, ['seek 8.3']],
    [16_700, 0.01, []],
  ])('of 16 s against a real %i ms at %f calls %j', async (real, fraction, after) => {
    const options = {signedIn: true, previewMs: 16_000, fullMs: {[B]: real}};
    const {source, run, newCalls} = await afterTrackA(options);
    source.engage({track: 1, fraction});
    newCalls();
    run(3000);
    expect(rounded(newCalls())).toEqual(after);
  });

  // Past the end the real player drops a seek, so the track has to be loaded again.
  it('loads again when it started past the end of the track', async () => {
    const {source, run, signals, newCalls} = await afterTrackA();
    source.engage({track: 1, fraction: 0.9});
    newCalls();
    run(100);
    expect(rounded(newCalls())).toEqual([`loadUri ${B} 15.03`, 'play']);
    expect(signals()).toEqual([]);
    run(5000);
    expect(signals()).toEqual([{type: 'ended', track: 1}]);
  });

  // As traced on the real player: paused at the end, then "playing" there twice.
  it('reads nothing into what the player repeats of the end it is leaving', async () => {
    const {source, ready, send, signals, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    send({duration: 29_700});
    source.engage({track: 1, fraction: 0.9});
    newCalls();
    const atEnd = {duration: 16_700, position: 16_700, playingURI: B};
    send({...atEnd, isPaused: true});
    send(atEnd);
    send(atEnd);
    expect(rounded(newCalls())).toEqual([`loadUri ${B} 15.03`, 'play']);
    send({...atEnd, isPaused: true, position: 15_000});
    send({...atEnd, position: 15_985});
    expect(signals()).toEqual([]);
    send(atEnd);
    expect(signals()).toEqual([{type: 'ended', track: 1}]);
  });

  it('still hears the end if the second start lands there too', async () => {
    const {source, ready, send, signals} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    send({duration: 29_700});
    source.engage({track: 1, fraction: 0.99});
    const atEnd = {duration: 16_700, position: 16_700, playingURI: B};
    send(atEnd);
    send({...atEnd, isPaused: true, position: 16_500});
    send(atEnd);
    expect(signals()).toEqual([{type: 'ended', track: 1}]);
  });
});

describe('speed', () => {
  it('waits for speed, pauses below it and resumes', async () => {
    const {source, host, load, run, newCalls} = setup();
    source.mount(host);
    await load();
    newCalls();

    source.setRate(0.5);
    source.engage({track: 0, fraction: 0});
    expect(newCalls()).toEqual([]);

    source.setRate(1);
    expect(newCalls()).toEqual(['play']);
    run(3000);

    source.setRate(0.5);
    expect(newCalls()).toEqual(['pause']);
    expect(source.getTransport().engaged).toBe(true);
    run(2000);

    source.setRate(1);
    expect(newCalls()).toEqual(['resume']);
  });

  it('counts 3 % either side as speed', async () => {
    const {source, ready, newCalls} = setup();
    await ready();
    source.setRate(0);
    newCalls();
    source.engage({track: 0, fraction: 0});

    source.setRate(0.96);
    source.setRate(1.04);
    expect(newCalls()).toEqual([]);
    source.setRate(0.975);
    expect(newCalls()).toEqual(['play']);
  });
});

describe('the card sounding while the platter is not at speed', () => {
  /** Needle down on a platter that has not started. */
  async function resting(fakeOptions: FakeSpotifyOptions = {}) {
    const context = setup(fakeOptions);
    context.source.mount(context.host);
    await context.load();
    context.source.engage({track: 0, fraction: 0});
    context.newCalls();
    return context;
  }

  it('is paused, with the needle left down and nothing said of the user', async () => {
    const {fake, source, run, signals, newCalls} = await resting();
    fake.userPressPlay();
    run(3000);
    expect(newCalls()).toEqual(['pause']);
    expect(signals()).toEqual([]);
    expect(source.getTransport()).toMatchObject({engaged: true, playing: false});
  });

  it('is paused again if the player had not started yet', async () => {
    const {clock, send, newCalls} = await resting({blockPlay: true});
    send({isBuffering: true, duration: 0, position: 0, playingURI: ''});
    clock.advance(100);
    send();
    expect(newCalls()).toEqual(['pause', 'pause']);
  });

  it('waits out an update already on its way after our own pause', async () => {
    const {source, ready, run, clock, send, signals, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.setRate(0);
    newCalls();

    send();
    expect(newCalls()).toEqual([]);
    clock.advance(801);
    send({isPaused: true});
    expect(signals()).toEqual([]);
    send();
    expect(newCalls()).toEqual(['pause']);
  });
});

describe('end of a track', () => {
  it('says ended once and nothing about the user', async () => {
    const {source, ready, run, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(20_000);
    expect(signals()).toEqual([{type: 'ended', track: 0}]);
    expect(source.getTransport().engaged).toBe(false);
  });

  it('says ended a little before the last millisecond', async () => {
    const {source, ready, run, signals} = setup({previewMs: 2300});
    await ready();
    source.engage({track: 1, fraction: 0});
    // Updates at position 0, 1000 and 2000: the last one is 300 ms short of the end.
    run(2700);
    expect(signals()).toEqual([{type: 'ended', track: 1}]);
  });

  it('then says that nothing is playing', async () => {
    const {source, ready, send, events} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    events.length = 0;
    // Within the last 350 ms the player still says it is playing.
    send({position: 15_400, isBuffering: true});

    const silent = {
      engaged: false,
      playing: false,
      buffering: false,
      track: 0,
      fraction: 1,
      time: 15.636,
      duration: 15.636,
    };
    expect(events.map((event) => event.type)).toEqual(['transport', 'ended', 'transport']);
    expect(events.at(-1)).toEqual({type: 'transport', transport: silent});
    expect(source.getTransport()).toEqual(silent);
  });

  it('plays a track again that ended a moment before its last update', async () => {
    const {source, ready, send, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    send({position: 15_400});
    newCalls();
    source.engage({track: 0, fraction: 0.99});
    expect(newCalls().at(-1)).toBe('play');
  });

  // The real player repeats its last update, still "playing", and sends no pause.
  it('takes an update at the very end for silence', async () => {
    const {source, ready, clock, send, signals, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    send({position: 15_636});
    send({position: 15_636, isBuffering: true});
    expect(source.getTransport()).toMatchObject({playing: false, buffering: false, fraction: 1});

    clock.advance(2000);
    send({position: 15_636});
    expect(signals()).toEqual([{type: 'ended', track: 0}]);

    newCalls();
    source.engage({track: 0, fraction: 0.99});
    expect(newCalls()[1]).toBe('play');
  });

  it('lets the next track start as soon as it hears about the end', async () => {
    const {source, ready, run, signals} = setup();
    await ready();
    source.subscribe((event) => {
      if (event.type === 'ended' && event.track === 0) source.engage({track: 1, fraction: 0});
    });
    source.engage({track: 0, fraction: 0});
    run(20_000);
    expect(signals()).toEqual([{type: 'ended', track: 0}]);
    expect(source.getTransport()).toMatchObject({engaged: true, playing: true, track: 1});
  });
});

describe('the user inside the card', () => {
  it('reports a play once, and joins it without touching the player', async () => {
    const {fake, source, ready, run, signals, newCalls} = setup();
    await ready();
    newCalls();

    fake.userPressPlay();
    run(3000);
    expect(signals()).toEqual([{type: 'external', playing: true}]);

    const {fraction} = source.getTransport();
    source.engage({track: 0, fraction});
    run(2000);
    expect(newCalls()).toEqual([]);
    expect(source.getTransport()).toMatchObject({engaged: true, playing: true});
  });

  it('joins a play that was found before the platter reached speed', async () => {
    const {fake, source, host, load, run, newCalls} = setup();
    source.mount(host);
    await load();
    newCalls();
    fake.userPressPlay();
    run(1000);

    source.engage({track: 0, fraction: 0});
    source.setRate(1);
    expect(newCalls()).toEqual([]);
  });

  it('moves the player when the needle lands elsewhere in that track', async () => {
    const {fake, source, ready, run, newCalls} = setup();
    await ready();
    fake.userPressPlay();
    run(3000);
    newCalls();

    source.engage({track: 0, fraction: 0.5});
    expect(newCalls()).toEqual(['seek 7.818', 'resume']);
  });

  it('reports each new play while the needle is up', async () => {
    const {fake, ready, run, signals} = setup();
    await ready();
    fake.userPressPlay();
    run(2000);
    fake.userPressPause();
    fake.userPressPlay();
    run(2000);
    expect(signals()).toEqual([
      {type: 'external', playing: true},
      {type: 'external', playing: false},
      {type: 'external', playing: true},
    ]);
  });

  it('reports the pause after a play once', async () => {
    const {fake, ready, run, send, signals} = setup();
    await ready();
    fake.userPressPlay();
    run(2000);
    fake.userPressPause();
    send({isPaused: true});
    expect(signals()).toEqual([
      {type: 'external', playing: true},
      {type: 'external', playing: false},
    ]);
  });

  it('does not report our own pause after a play', async () => {
    const {fake, source, ready, run, signals} = setup();
    await ready();
    fake.userPressPlay();
    run(2000);
    source.disengage();
    expect(signals()).toEqual([{type: 'external', playing: true}]);
  });

  it('reports a play on the next side, though the last one was never paused', async () => {
    const {fake, ready, load, run, signals} = setup();
    await ready();
    fake.userPressPlay();
    run(2000);
    await load([TRACKS[1]]);
    fake.userPressPlay();
    run(2000);
    expect(signals()).toEqual([
      {type: 'external', playing: true},
      {type: 'external', playing: true},
    ]);
  });

  it('leaves the needle down when the card is paused below speed', async () => {
    const {fake, source, ready, run, clock, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.setRate(0);
    clock.advance(3000);

    fake.userPressPlay();
    run(2000);
    fake.userPressPause();
    expect(signals()).toEqual([]);
    expect(source.getTransport().engaged).toBe(true);
  });

  it('reports a pause, then the next play', async () => {
    const {fake, source, ready, run, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);

    fake.userPressPause();
    expect(signals()).toEqual([{type: 'external', playing: false}]);
    expect(source.getTransport().engaged).toBe(false);

    fake.userPressPlay();
    run(2000);
    expect(signals()).toEqual([
      {type: 'external', playing: false},
      {type: 'external', playing: true},
    ]);
  });

  it('does not take our own disengage for the user', async () => {
    const {source, ready, run, signals, newCalls} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    newCalls();

    source.disengage();
    run(2000);
    expect(newCalls()).toEqual(['pause']);
    expect(signals()).toEqual([]);
    expect(source.getTransport()).toMatchObject({engaged: false, playing: false});
  });
});

// What the real player does that the fake does not.
describe('updates that are not the user', () => {
  it('ignores the pauses the player reports before a loaded track sounds', async () => {
    const {source, ready, run, send, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.engage({track: 1, fraction: 0.5});
    send({isPaused: true, isBuffering: true, playingURI: B, position: 7818});
    expect(signals()).toEqual([]);
    expect(source.getTransport().engaged).toBe(true);
  });

  it('pauses before the player has said anything, when the needle leaves', async () => {
    const {source, ready, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    newCalls();
    source.disengage();
    expect(newCalls()).toEqual(['pause']);
  });

  it('pauses again when the player drops a pause sent before it started', async () => {
    const {source, ready, clock, send, signals, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    source.disengage();
    newCalls();

    clock.advance(1100);
    send();
    expect(newCalls()).toEqual(['pause']);
    expect(signals()).toEqual([]);

    // Much later it can only be the user.
    clock.advance(1500);
    send();
    expect(newCalls()).toEqual([]);
    expect(signals()).toEqual([{type: 'external', playing: true}]);
  });

  it('does the same when the platter slows before the player started', async () => {
    const {source, ready, send, signals, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    source.setRate(0);
    newCalls();
    send();
    expect(newCalls()).toEqual(['pause']);
    expect(source.getTransport().engaged).toBe(true);
    send({isPaused: true});
    expect(signals()).toEqual([]);
  });

  it('lets it start when the platter is back at speed', async () => {
    const {source, ready, send, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    source.setRate(0);
    source.setRate(1);
    newCalls();
    send();
    expect(newCalls()).toEqual([]);
  });

  it('waits out an update already on its way when the needle leaves', async () => {
    const {source, ready, run, clock, send, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.disengage();

    send();
    clock.advance(800);
    send();
    expect(signals()).toEqual([]);
    clock.advance(1);
    send();
    expect(signals()).toEqual([{type: 'external', playing: true}]);
  });

  it('takes a pause soon after our own for ours', async () => {
    const {source, ready, run, clock, send, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(3000);
    source.setRate(0);
    source.setRate(1);

    send();
    send({isPaused: true});
    expect(signals()).toEqual([]);
    clock.advance(801);
    send({isPaused: true});
    expect(signals()).toEqual([{type: 'external', playing: false}]);
  });

  it('takes playback right after the end for the player settling', async () => {
    const {source, ready, clock, send, signals} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    send({position: 15636});
    expect(signals()).toEqual([{type: 'ended', track: 0}]);

    clock.advance(1499);
    send();
    expect(signals()).toHaveLength(1);
    clock.advance(1);
    send();
    expect(signals().at(-1)).toEqual({type: 'external', playing: true});
  });
});

describe('a browser that wants a tap', () => {
  it('says blocked after 2.5 s, and unblocked once the user taps', async () => {
    const {fake, source, ready, run, signals} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0.5});

    run(2480);
    expect(signals()).toEqual([]);
    run(20);
    expect(signals()).toEqual([{type: 'blocked', reason: 'gesture'}]);
    run(5000);
    expect(signals()).toHaveLength(1);

    fake.userPressPlay();
    run(1000);
    expect(signals()).toEqual([{type: 'blocked', reason: 'gesture'}, {type: 'unblocked'}]);
    // The needle stayed down, so the deck carries on from the wanted point.
    expect(fake.calls).toContain('seek 7.818');
  });

  it('says nothing when it plays in time, or when the needle leaves first', async () => {
    const {source, ready, run, clock, signals} = setup();
    await ready();
    source.engage({track: 0, fraction: 0});
    run(5000);
    expect(signals()).toEqual([]);

    const blocked = setup({blockPlay: true});
    await blocked.ready();
    blocked.source.engage({track: 0, fraction: 0});
    blocked.source.disengage();
    blocked.run(5000);
    expect(blocked.signals()).toEqual([]);
    expect(clock.pending()).toBe(0);
  });
});

describe('a player that cannot be loaded', () => {
  const unavailable: SourceEvent = {type: 'blocked', reason: 'unavailable'};

  it('says so when the script fails, and loads on retry', async () => {
    const fake = createFakeSpotify();
    let attempts = 0;
    const loadApi = async () => {
      if (++attempts === 1) throw new Error('no script');
      return fake.api;
    };
    const {source, host, signals} = setup({}, {loadApi});
    source.mount(host);

    await expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    expect(signals()).toEqual([unavailable]);

    source.retry();
    await flush();
    fake.advance(0);
    await flush();
    expect(signals()).toEqual([unavailable, {type: 'unblocked'}]);
    source.setRate(1);
    source.engage({track: 0, fraction: 0});
    expect(fake.calls).toEqual(['play']);
  });

  it('gives up after 8 s, and loads on retry', async () => {
    const fake = createFakeSpotify();
    let attempts = 0;
    const loadApi = () =>
      ++attempts === 1 ? new Promise<never>(() => {}) : Promise.resolve(fake.api);
    const {source, host, clock, signals} = setup({}, {loadApi});
    source.mount(host);

    const loading = source.load(TRACKS);
    const rejected = expect(loading).rejects.toThrow('spotify unavailable');
    await flush();
    clock.advance(7999);
    expect(signals()).toEqual([]);
    clock.advance(1);
    await rejected;
    expect(signals()).toEqual([unavailable]);

    source.retry();
    await flush();
    fake.advance(0);
    await flush();
    expect(fake.elements).toHaveLength(1);
    expect(clock.pending()).toBe(0);
  });

  it('gives up on a player that is not ready in 8 s, and makes a new one on retry', async () => {
    const {fake, source, host, hold, clock, signals, newCalls} = setup();
    hold.ready = true;
    source.mount(host);
    const rejected = expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    await flush();
    fake.advance(0);
    clock.advance(7999);
    expect(signals()).toEqual([]);
    clock.advance(1);
    await rejected;
    expect(signals()).toEqual([unavailable]);
    expect(newCalls()).toEqual(['destroy']);
    expect(host.children).toHaveLength(0);

    hold.ready = false;
    source.retry();
    await flush();
    fake.advance(0);
    await flush();
    expect(signals()).toEqual([unavailable, {type: 'unblocked'}]);
    expect(host.children).toHaveLength(1);
    expect(clock.pending()).toBe(0);
  });

  it('leaves no wait behind when the player cannot be created', async () => {
    const {fake, source, host, clock} = setup();
    const create = fake.api.createController;
    fake.api.createController = () => {
      throw new Error('no player');
    };
    source.mount(host);
    await expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    expect(clock.pending()).toBe(0);
    expect(host.children).toHaveLength(0);

    fake.api.createController = create;
    source.retry();
    await flush();
    clock.advance(4000);
    fake.advance(0);
    await flush();
    expect(fake.elements).toHaveLength(1);
    expect(clock.pending()).toBe(0);
  });

  it('takes down the card of a player that never arrives, and destroys it if it does', async () => {
    const {fake, source, host, clock} = setup();
    let handOver = () => {};
    const create = fake.api.createController;
    fake.api.createController = (element, options, callback) => {
      element.replaceWith(document.createElement('iframe'));
      handOver = () => create(document.createElement('div'), options, callback);
    };
    const placeholder = host.appendChild(document.createElement('p'));
    source.mount(host);
    const rejected = expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    await flush();
    clock.advance(8000);
    await rejected;
    expect([...host.children]).toEqual([placeholder]);

    handOver();
    expect(fake.calls).toEqual(['destroy']);
  });

  it('gives up on a later load that is not answered in 8 s', async () => {
    const {fake, source, hold, ready, clock, signals} = setup();
    await ready();

    hold.ready = true;
    const first = expect(source.load([TRACKS[1]])).rejects.toThrow('spotify unavailable');
    await flush();
    clock.advance(5000);
    // A newer load takes over the wait.
    const second = expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    await flush();
    clock.advance(7999);
    fake.advance(0);
    expect(signals()).toEqual([]);
    // A needle put down just before: the failure lifts it, and nothing more is said of it.
    source.engage({track: 0, fraction: 0});
    clock.advance(1);
    await Promise.all([first, second]);
    expect(source.getTransport().engaged).toBe(false);
    clock.advance(3000);
    expect(signals()).toEqual([unavailable]);
    source.engage({track: 0, fraction: 0});
    expect(source.getTransport().engaged).toBe(false);

    hold.ready = false;
    source.retry();
    await flush();
    fake.advance(0);
    await flush();
    expect(fake.elements).toHaveLength(2);
    expect(signals()).toEqual([unavailable, {type: 'unblocked'}]);
  });

  it('resolves a later load when the player answers it', async () => {
    const {fake, source, ready, clock} = setup();
    await ready();
    let resolved = false;
    const loading = source.load([TRACKS[1]]).then(() => (resolved = true));
    await flush();
    expect(resolved).toBe(false);
    fake.advance(0);
    await loading;
    expect(clock.pending()).toBe(0);
  });

  it('only retries after a failure', async () => {
    const {source, ready, newCalls} = setup();
    await ready();
    // Another track than the one a fresh load would put in the player.
    source.engage({track: 1, fraction: 0});
    newCalls();
    source.retry();
    await flush();
    expect(newCalls()).toEqual([]);
  });

  it('adds the Spotify script to the page once, and again after it failed', async () => {
    const fake = createFakeSpotify();
    const scripts = () => [...document.head.querySelectorAll('script')];
    const page = window as Window & {onSpotifyIframeApiReady?: (api: unknown) => void};
    const first = createSpotifySource();
    const second = createSpotifySource();
    first.mount(document.createElement('div'));
    second.mount(document.createElement('div'));

    const failures = [first.load(TRACKS), second.load(TRACKS)].map((loading) =>
      expect(loading).rejects.toThrow('spotify unavailable'),
    );
    await flush();
    expect(scripts().map((s) => [s.src, s.async])).toEqual([
      ['https://open.spotify.com/embed/iframe-api/v1', true],
    ]);
    scripts()[0].dispatchEvent(new Event('error'));
    await Promise.all(failures);

    first.retry();
    await flush();
    expect(scripts()).toHaveLength(1);
    page.onSpotifyIframeApiReady?.(fake.api);
    await flush();
    expect(fake.elements).toHaveLength(1);
    first.dispose();
    second.dispose();
  });
});

describe('dispose', () => {
  it('drops the wait for a player that is not ready yet', async () => {
    const {source, host, clock} = setup();
    source.mount(host);
    void source.load(TRACKS);
    await flush();
    source.dispose();
    expect(clock.pending()).toBe(0);
  });

  it('destroys a player that the API hands over after it', async () => {
    const {fake, source, host} = setup();
    let handOver = () => {};
    const create = fake.api.createController;
    fake.api.createController = (element, options, callback) => {
      handOver = () => create(element, options, callback);
    };
    source.mount(host);
    void source.load(TRACKS);
    await flush();
    source.dispose();
    handOver();
    expect(fake.calls).toEqual(['destroy']);
  });

  it('says nothing about a load that fails after it', async () => {
    let fail = () => {};
    const loadApi = () =>
      new Promise<never>((_resolve, reject) => (fail = () => reject(new Error('no script'))));
    const {source, host, events} = setup({}, {loadApi});
    source.mount(host);
    const rejected = expect(source.load(TRACKS)).rejects.toThrow('spotify unavailable');
    await flush();
    source.dispose();
    fail();
    await rejected;
    expect(events).toEqual([]);
  });

  it('destroys the player, drops its timers and tells subscribers nothing more', async () => {
    const {fake, source, ready, clock, events, newCalls} = setup({blockPlay: true});
    await ready();
    source.engage({track: 0, fraction: 0});
    newCalls();

    source.dispose();
    expect(newCalls()).toEqual(['destroy']);
    expect(clock.pending()).toBe(0);
    const heard = events.length;
    fake.userPressPlay();
    fake.advance(2000);
    expect(events).toHaveLength(heard);
  });

  it('does not create a player that arrives after it', async () => {
    const {fake, source, host} = setup();
    source.mount(host);
    void source.load(TRACKS).catch(() => {});
    source.dispose();
    await flush();
    expect(fake.elements).toHaveLength(0);
  });

  it('stops telling a subscriber that unsubscribed', async () => {
    const {source, ready, run} = setup();
    await ready();
    let count = 0;
    const unsubscribe = source.subscribe(() => count++);
    unsubscribe();
    source.engage({track: 0, fraction: 0});
    run(1000);
    expect(count).toBe(0);
  });
});
