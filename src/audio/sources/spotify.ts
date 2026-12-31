import type {SpotifySource} from '../types';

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

/** Drives Spotify's embedded player. The card stays visible and unaltered in its host element. */
export function createSpotifySource(_options: SpotifyOptions = {}): SpotifySource {
  throw new Error('not implemented');
}
