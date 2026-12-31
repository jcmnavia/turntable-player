import type {PlayPoint, SourceEvent, SourceTrack, SpotifySource, Transport} from '../types';

const API_URL = 'https://open.spotify.com/embed/iframe-api/v1';
/** The height of Spotify's compact card. */
const CARD_HEIGHT = 152;
/** The sealed sound plays only while the record turns this close to its own speed. */
const SPEED_TOLERANCE = 0.03;
const LOAD_TIMEOUT = 8000;
const GESTURE_TIMEOUT = 2500;
/** Below this fraction a track not yet measured is simply played from its start. */
const FROM_START = 0.01;
/** A wanted point this close (ms) to what is playing is joined, not sought. */
const JOIN_WITHIN = 1500;
/** An update this close (ms) to the duration is the end of the track. */
const END_WITHIN = 350;
/** What the player reports this soon (ms) after our own `pause()` is not the user's doing. */
const OWN_PAUSE = 800;
/**
 * The real player drops a `pause()` sent before it has started. Playback this soon (ms) after one
 * is our own `play()` landing late, and is paused again.
 */
const LATE_START = 2500;
/** Playback this soon (ms) after `ended` is the player settling, not the user. */
const OWN_END = 1500;

export interface SpotifyOptions {
  /** Where the iFrame API script comes from. Tests pass a fake loader instead. */
  loadApi?: () => Promise<SpotifyIframeApi>;
  /** Clock and timers, injectable for tests. */
  now?: () => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

/** The parts of Spotify's iFrame API this app uses (developer.spotify.com/documentation/embeds). */
export interface SpotifyIframeApi {
  createController(
    element: HTMLElement,
    options: {uri?: string; width?: number | string; height?: number | string},
    callback: (controller: SpotifyController) => void,
  ): void;
}

export interface SpotifyPlaybackData {
  isPaused: boolean;
  isBuffering: boolean;
  /** Milliseconds. */
  duration: number;
  /** Milliseconds. */
  position: number;
  playingURI: string;
}

export interface SpotifyController {
  loadUri(uri: string, preferVideo?: boolean, startAt?: number): void;
  play(): void;
  pause(): void;
  resume(): void;
  togglePlay(): void;
  /** Seconds. */
  seek(seconds: number): void;
  destroy(): void;
  addListener(event: 'ready', listener: () => void): void;
  addListener(event: 'playback_started', listener: (e: {data: {playingURI: string}}) => void): void;
  addListener(event: 'playback_update', listener: (e: {data: SpotifyPlaybackData}) => void): void;
}

let apiScript: Promise<SpotifyIframeApi> | null = null;

/** Adds Spotify's script to the page, once unless it fails. */
function loadSpotifyApi(): Promise<SpotifyIframeApi> {
  apiScript ??= new Promise((resolve, reject) => {
    const page = window as Window & {onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void};
    const script = document.createElement('script');
    script.src = API_URL;
    script.async = true;
    script.addEventListener('error', () => {
      script.remove();
      apiScript = null;
      reject(new Error('spotify api script failed'));
    });
    page.onSpotifyIframeApiReady = resolve;
    document.head.append(script);
  });
  return apiScript;
}

/** Drives Spotify's embedded player. The card stays visible and unaltered in its host element. */
export function createSpotifySource(options: SpotifyOptions = {}): SpotifySource {
  const {
    loadApi = loadSpotifyApi,
    now = () => performance.now(),
    setTimeout: setTimer = (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
    clearTimeout: clearTimer = (handle: unknown) => globalThis.clearTimeout(handle as number),
  } = options;

  const listeners = new Set<(event: SourceEvent) => void>();
  let host: HTMLElement | null = null;
  let onMount: (element: HTMLElement) => void;
  const mounted = new Promise<HTMLElement>((resolve) => (onMount = resolve));
  let tracks: readonly SourceTrack[] = [];

  let connection: Promise<SpotifyController> | null = null;
  let controller: SpotifyController | null = null;
  let ready = false;
  let unavailable = false;
  let disposed = false;
  let loadTimer: unknown = null;

  // What is known of the player.
  let loadedUri = '';
  let last: SpotifyPlaybackData | null = null;
  let sounding = false;
  /** The loaded track has sounded and not ended. Only then does the real player obey a seek. */
  let started = false;
  /** Seconds each track plays for, as the player reported it. */
  const measured = new Map<string, number>();
  /** Without a sign-in every track is a clip: the length last seen of one. */
  let clip: number | undefined;

  // What the needle asks for.
  let engaged = false;
  let wanted: PlayPoint = {track: 0, fraction: 0};
  let atSpeed = false;
  /** `play` or `resume` was asked for and nothing has been heard of it yet. */
  let starting = false;
  /** The wanted track has sounded since it was last asked for: only then can the user pause it. */
  let heard = false;
  /** The point to seek to once the track's duration is known. */
  let pendingSeek: number | null = null;
  /** The track we paused ourselves at a known position. */
  let pausedUri = '';

  let watchdog: unknown = null;
  let refused = false;
  let pausedAt = -Infinity;
  let lateUntil = -Infinity;
  let endedAt = -Infinity;
  let announced = false;
  let transport: Transport = {
    engaged: false,
    playing: false,
    buffering: false,
    track: 0,
    fraction: 0,
    time: 0,
    duration: 0,
  };

  const getTransport = (): Transport => ({...transport, engaged});

  const emit = (event: SourceEvent) => {
    for (const listener of listeners) listener(event);
  };

  const wantedUri = () => tracks[wanted.track]?.spotifyUri ?? '';

  const stopWatchdog = () => {
    if (watchdog !== null) clearTimer(watchdog);
    watchdog = null;
  };

  const awaitSound = () => {
    starting = true;
    heard = false;
    lateUntil = -Infinity;
    stopWatchdog();
    watchdog = setTimer(() => {
      watchdog = null;
      refused = true;
      emit({type: 'blocked', reason: 'gesture'});
    }, GESTURE_TIMEOUT);
  };

  const pause = () => {
    pausedAt = now();
    if (starting) lateUntil = pausedAt + LATE_START;
    starting = heard = sounding = false;
    stopWatchdog();
    controller?.pause();
  };

  const isPlayingAt = (uri: string, fraction: number) =>
    sounding &&
    last?.playingURI === uri &&
    Math.abs(last.position - fraction * last.duration) <= JOIN_WITHIN;

  const loadTrack = (uri: string, startAt?: number) => {
    loadedUri = uri;
    sounding = started = false;
    if (startAt === undefined) controller?.loadUri(uri);
    else controller?.loadUri(uri, false, startAt);
  };

  /** Starts, or joins, the wanted point. Only ever called at speed. */
  const start = () => {
    const uri = wantedUri();
    pendingSeek = null;
    if (isPlayingAt(uri, wanted.fraction)) {
      heard = true;
      return;
    }
    const seconds = measured.get(uri) ?? clip;
    awaitSound();
    if (seconds === undefined) {
      if (wanted.fraction > FROM_START) pendingSeek = wanted.fraction;
      if (uri !== loadedUri) loadTrack(uri);
      controller?.play();
    } else if (uri !== loadedUri || !started) {
      loadTrack(uri, wanted.fraction * seconds);
      controller?.play();
    } else {
      controller?.seek(wanted.fraction * seconds);
      controller?.resume();
    }
  };

  const onUpdate = ({data}: {data: SpotifyPlaybackData}) => {
    if (disposed) return;
    const {isPaused, isBuffering, position, playingURI: uri} = data;
    const time = position / 1000;
    const duration = data.duration / 1000;
    const index = tracks.findIndex((track) => track.spotifyUri === uri);
    if (duration > 0 && uri) {
      measured.set(uri, duration);
      const nominal = tracks[index]?.duration ?? 0;
      if (nominal > 40 && duration < nominal / 2) clip = duration;
    }
    last = data;
    sounding = !isPaused;
    transport = {
      engaged,
      playing: !isPaused && !isBuffering,
      buffering: isBuffering,
      track: index < 0 ? wanted.track : index,
      fraction: duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0,
      time,
      duration,
    };
    const events: SourceEvent[] = [{type: 'transport', transport: getTransport()}];

    const late = !isPaused && now() < lateUntil;
    const audible = !isPaused && duration > 0;
    if (audible && refused) {
      refused = false;
      events.push({type: 'unblocked'});
    }
    if (audible && uri === wantedUri()) {
      heard = true;
      starting = false;
      stopWatchdog();
    }

    const atEnd = duration > 0 && position >= data.duration - END_WITHIN;
    if (uri === loadedUri) {
      if (atEnd) started = false;
      else if (audible) started = true;
    }
    if (engaged && atEnd && uri === wantedUri()) {
      engaged = false;
      pendingSeek = null;
      endedAt = now();
      events.push({type: 'ended', track: wanted.track});
    } else if (!engaged) {
      if (isPaused) announced = false;
      else if (
        audible &&
        !late &&
        !announced &&
        now() - pausedAt > OWN_PAUSE &&
        now() - endedAt >= OWN_END
      ) {
        announced = true;
        events.push({type: 'external', playing: true});
      }
    } else if (isPaused && atSpeed && heard && now() - pausedAt > OWN_PAUSE) {
      engaged = false;
      events.push({type: 'external', playing: false});
    }

    events.forEach(emit);
    // Both after the events: a listener may have moved the needle, which changes what is due.
    if (late && now() < lateUntil) pause();
    if (pendingSeek !== null && heard) {
      const seconds = pendingSeek * duration;
      pendingSeek = null;
      controller?.seek(seconds);
    }
  };

  const loadApiInTime = () =>
    new Promise<SpotifyIframeApi>((resolve, reject) => {
      loadTimer = setTimer(() => reject(new Error('timed out')), LOAD_TIMEOUT);
      loadApi()
        .then(resolve, reject)
        .finally(() => clearTimer(loadTimer));
    });

  const open = async () => {
    const element = await mounted;
    const api = await loadApiInTime();
    if (disposed) throw new Error('disposed');
    const child = element.ownerDocument.createElement('div');
    element.append(child);
    return new Promise<SpotifyController>((resolve) => {
      loadedUri = tracks[0].spotifyUri!;
      api.createController(
        child,
        {uri: loadedUri, width: '100%', height: CARD_HEIGHT},
        (player) => {
          if (disposed) return player.destroy();
          controller = player;
          player.addListener('playback_update', onUpdate);
          player.addListener('ready', () => resolve(player));
        },
      );
    });
  };

  /** One player for the life of the source; a failed attempt can be made again. */
  const connect = () =>
    (connection ??= open().then(
      (player) => {
        ready = true;
        if (unavailable) {
          unavailable = false;
          emit({type: 'unblocked'});
        }
        return player;
      },
      () => {
        connection = null;
        unavailable = true;
        emit({type: 'blocked', reason: 'unavailable'});
        throw new Error('spotify unavailable');
      },
    ));

  const load = async (next: readonly SourceTrack[]) => {
    if (next.some((track) => !track.spotifyUri)) throw new Error('track has no spotifyUri');
    tracks = next;
    await connect();
    const uri = tracks[0].spotifyUri!;
    if (uri !== loadedUri) loadTrack(uri);
  };

  return {
    kind: 'spotify',
    sealed: true,
    mount(element) {
      if (host && host !== element) throw new Error('already mounted');
      host = element;
      onMount(element);
    },
    load,
    retry() {
      // A failure is reported as an event, so the rejection has nothing to add.
      if (unavailable) load(tracks).catch(() => {});
    },
    engage(at) {
      if (!ready) return;
      wanted = {...at};
      engaged = true;
      announced = heard = false;
      pendingSeek = null;
      pausedUri = '';
      if (atSpeed) start();
    },
    disengage() {
      engaged = false;
      pendingSeek = null;
      pausedUri = '';
      stopWatchdog();
      if (starting || sounding) pause();
    },
    setRate(rate) {
      const next = Math.abs(rate - 1) <= SPEED_TOLERANCE;
      if (next === atSpeed) return;
      atSpeed = next;
      if (!engaged) return;
      if (!atSpeed) {
        if (!starting && !sounding) return;
        pausedUri = heard ? wantedUri() : '';
        pause();
      } else if (pausedUri && pausedUri === loadedUri) {
        pausedUri = '';
        awaitSound();
        controller?.resume();
      } else {
        start();
      }
    },
    getTransport,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    dispose() {
      disposed = true;
      engaged = ready = false;
      stopWatchdog();
      clearTimer(loadTimer);
      controller?.destroy();
      controller = null;
      listeners.clear();
    },
  };
}
