/**
 * A stand-in for Spotify's iFrame API that replays the event shapes recorded from the real one.
 * Its clock only moves with `advance`. It runs in Node, jsdom and the browser.
 */
import type {SpotifyController, SpotifyIframeApi, SpotifyPlaybackData} from '../sources/spotify';

export interface FakeSpotifyOptions {
  /** Clip length in ms when not signed in. Default 15636. */
  previewMs?: number;
  /** Real lengths in ms per track URI, used when `signedIn`. */
  fullMs?: Record<string, number>;
  signedIn?: boolean;
  /** Safari: `play()` and `resume()` do nothing until `userPressPlay()`. */
  blockPlay?: boolean;
}

export interface FakeSpotify {
  api: SpotifyIframeApi;
  /** Every controller method call, e.g. 'loadUri spotify:track:a 0', 'play', 'pause', 'seek 7.8', 'destroy'. */
  calls: string[];
  /** Elements passed to createController. */
  elements: HTMLElement[];
  /** Moves the fake's clock forward, emitting the updates the real player would. */
  advance(ms: number): void;
  /** The user presses play / pause inside the card. */
  userPressPlay(): void;
  userPressPause(): void;
}

/** After `play()`: the duration arrives, then buffering ends. Then one update a second. */
const DURATION_AT = 40;
const SOUND_AT = 700;
const UPDATE_EVERY = 1000;

type Listener = (event?: unknown) => void;

export function createFakeSpotify(options: FakeSpotifyOptions = {}): FakeSpotify {
  const calls: string[] = [];
  const elements: HTMLElement[] = [];
  const listeners = new Map<string, Listener[]>();
  let iframe: HTMLElement | null = null;
  let blocked = options.blockPlay ?? false;
  let readyPending = false;
  let uri = '';
  let position = 0;
  let stage: 'paused' | 'loading' | 'buffering' | 'sounding' = 'paused';
  /** Ms since `play()` while starting, since the last periodic update while sounding. */
  let elapsed = 0;

  const emit = (name: string, event?: unknown) => {
    for (const listener of listeners.get(name) ?? []) listener(event);
  };

  const duration = () =>
    (options.signedIn ? options.fullMs?.[uri] : undefined) ?? options.previewMs ?? 15636;

  const data = (changes: Partial<SpotifyPlaybackData> = {}): SpotifyPlaybackData => ({
    isPaused: stage === 'paused',
    isBuffering: stage === 'loading' || stage === 'buffering',
    duration: duration(),
    position,
    playingURI: uri,
    ...changes,
  });

  const update = (changes?: Partial<SpotifyPlaybackData>) =>
    emit('playback_update', {data: data(changes)});

  const start = () => {
    if (stage !== 'paused') return;
    stage = 'loading';
    elapsed = 0;
    update({duration: 0, position: 0, playingURI: ''});
  };

  const stop = () => {
    stage = 'paused';
    update();
  };

  const end = () => {
    const last = data({position: duration(), isPaused: false, isBuffering: false});
    stage = 'paused';
    position = 0;
    const rest = data();
    emit('playback_update', {data: last});
    emit('playback_update', {data: rest});
  };

  const controller: SpotifyController = {
    loadUri(next, _preferVideo, startAt = 0) {
      calls.push(`loadUri ${next} ${startAt}`);
      stage = 'paused';
      uri = next;
      position = Math.min(startAt * 1000, duration());
      readyPending = true;
    },
    play() {
      calls.push('play');
      if (!blocked) start();
    },
    resume() {
      calls.push('resume');
      if (!blocked) start();
    },
    pause() {
      calls.push('pause');
      stop();
    },
    togglePlay() {
      calls.push('togglePlay');
      if (stage !== 'paused') stop();
      else if (!blocked) start();
    },
    seek(seconds) {
      calls.push(`seek ${seconds}`);
      position = Math.max(0, seconds * 1000);
      if (stage === 'sounding') elapsed = 0;
      if (position >= duration()) end();
      else update();
    },
    destroy() {
      calls.push('destroy');
      stage = 'paused';
      listeners.clear();
      iframe?.remove();
    },
    addListener(event: string, listener: unknown) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener as Listener]);
    },
  };

  return {
    calls,
    elements,
    api: {
      createController(element, {uri: first = '', width, height}, callback) {
        elements.push(element);
        iframe = element.ownerDocument.createElement('iframe');
        // As the real one does: the size asked for goes on the frame.
        if (width !== undefined) iframe.setAttribute('width', String(width));
        if (height !== undefined) iframe.setAttribute('height', String(height));
        element.replaceWith(iframe);
        uri = first;
        readyPending = true;
        callback(controller);
      },
    },
    advance(ms) {
      if (readyPending) {
        readyPending = false;
        emit('ready');
      }
      let left = ms;
      while (stage !== 'paused') {
        const next =
          stage === 'loading'
            ? DURATION_AT - elapsed
            : stage === 'buffering'
              ? SOUND_AT - elapsed
              : Math.min(UPDATE_EVERY - elapsed, duration() - position);
        const step = Math.min(next, left);
        elapsed += step;
        left -= step;
        if (stage === 'sounding') position += step;
        if (step < next) break;

        if (stage === 'loading') {
          stage = 'buffering';
          update();
          emit('playback_started', {data: {playingURI: uri}});
        } else if (stage === 'buffering') {
          stage = 'sounding';
          elapsed = 0;
          update();
        } else if (position >= duration()) {
          end();
        } else {
          elapsed = 0;
          update();
        }
      }
    },
    userPressPlay() {
      blocked = false;
      start();
    },
    userPressPause() {
      stop();
    },
  };
}
